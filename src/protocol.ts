export const PROTOCOL_VERSION = 1 as const;
export const DEFAULT_PORT = 43821;
export const LOOPBACK_HOST = "127.0.0.1";
export const HEARTBEAT_INTERVAL_MS = 5_000;
export const CLIENT_TIMEOUT_MS = 15_000;

export interface EditorActivity {
    fileName?: string;
    language?: string;
    workspace?: string;
    startedAt: number;
}

export interface HelloMessage {
    version: typeof PROTOCOL_VERSION;
    type: "hello";
    server: "vscode-vencord-presence";
    heartbeatIntervalMs: number;
}

export interface ActivityMessage {
    version: typeof PROTOCOL_VERSION;
    type: "activity";
    activity: EditorActivity | null;
}

export interface HeartbeatMessage {
    version: typeof PROTOCOL_VERSION;
    type: "heartbeat";
    timestamp: number;
}

export type ServerMessage = HelloMessage | ActivityMessage | HeartbeatMessage;

export interface ClientHelloMessage {
    version: typeof PROTOCOL_VERSION;
    type: "hello";
    client: "vencord";
}

export interface PongMessage {
    version: typeof PROTOCOL_VERSION;
    type: "pong";
    timestamp: number;
}

export type ClientMessage = ClientHelloMessage | PongMessage;

export function encodeServerMessage(message: ServerMessage) {
    return JSON.stringify(message);
}

export function parseClientMessage(raw: string): ClientMessage | null {
    try {
        const value = JSON.parse(raw) as Partial<ClientMessage>;

        if (value.version !== PROTOCOL_VERSION)
            return null;

        if (value.type === "hello" && value.client === "vencord")
            return value as ClientHelloMessage;

        if (value.type === "pong" && typeof value.timestamp === "number")
            return value as PongMessage;
    } catch {
        // Invalid messages are ignored. The connection stays alive so one bad
        // packet cannot force a reconnect loop.
    }

    return null;
}
