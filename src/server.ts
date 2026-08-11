import { RawData, WebSocket, WebSocketServer } from "ws";

import {
    CLIENT_TIMEOUT_MS,
    HEARTBEAT_INTERVAL_MS,
    LOOPBACK_HOST,
    PROTOCOL_VERSION,
    type EditorActivity,
    encodeServerMessage,
    parseClientMessage
} from "./protocol";

interface ClientState {
    greeted: boolean;
    lastPongAt: number;
}

export class PresenceServer {
    private server?: WebSocketServer;
    private heartbeatTimer?: NodeJS.Timeout;
    private readonly clients = new Map<WebSocket, ClientState>();
    private currentActivity: EditorActivity | null = null;

    public constructor(
        private readonly port: number,
        private readonly log: (message: string) => void,
        private readonly onConnectionCountChanged: (count: number) => void
    ) {}

    public async start() {
        if (this.server)
            return;

        const server = new WebSocketServer({
            host: LOOPBACK_HOST,
            port: this.port
        });

        await new Promise<void>((resolve, reject) => {
            const onListening = () => {
                server.off("error", onStartupError);
                resolve();
            };
            const onStartupError = (error: Error) => {
                server.off("listening", onListening);
                reject(error);
            };

            server.once("listening", onListening);
            server.once("error", onStartupError);
        });

        this.server = server;
        this.log(`Listening on ws://${LOOPBACK_HOST}:${this.port}`);

        server.on("connection", socket => this.handleConnection(socket));
        server.on("error", error => this.log(`WebSocket server error: ${error.message}`));

        this.heartbeatTimer = setInterval(() => this.heartbeat(), HEARTBEAT_INTERVAL_MS);
    }

    public setActivity(activity: EditorActivity | null) {
        this.currentActivity = activity;
        const message = encodeServerMessage({
            version: PROTOCOL_VERSION,
            type: "activity",
            activity
        });

        for (const [socket, state] of this.clients) {
            if (state.greeted && socket.readyState === WebSocket.OPEN)
                socket.send(message);
        }
    }

    public async stop() {
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = undefined;
        }

        for (const socket of this.clients.keys())
            socket.close(1001, "VS Code extension stopping");

        this.clients.clear();
        this.onConnectionCountChanged(0);

        const server = this.server;
        this.server = undefined;

        if (!server)
            return;

        await new Promise<void>(resolve => server.close(() => resolve()));
    }

    private handleConnection(socket: WebSocket) {
        this.clients.set(socket, {
            greeted: false,
            lastPongAt: Date.now()
        });

        socket.send(encodeServerMessage({
            version: PROTOCOL_VERSION,
            type: "hello",
            server: "vscode-vencord-presence",
            heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS
        }));

        socket.on("message", data => this.handleMessage(socket, data));
        socket.on("close", () => {
            this.clients.delete(socket);
            this.reportConnectionCount();
        });
        socket.on("error", error => this.log(`Client connection error: ${error.message}`));
    }

    private handleMessage(socket: WebSocket, data: RawData) {
        const message = parseClientMessage(data.toString());
        if (!message)
            return;

        const state = this.clients.get(socket);
        if (!state)
            return;

        if (message.type === "hello") {
            const wasGreeted = state.greeted;
            state.greeted = true;
            state.lastPongAt = Date.now();

            if (!wasGreeted) {
                this.log("Vencord client connected.");
                this.reportConnectionCount();
            }

            socket.send(encodeServerMessage({
                version: PROTOCOL_VERSION,
                type: "activity",
                activity: this.currentActivity
            }));
            return;
        }

        state.lastPongAt = Date.now();
    }

    private heartbeat() {
        const now = Date.now();
        const heartbeat = encodeServerMessage({
            version: PROTOCOL_VERSION,
            type: "heartbeat",
            timestamp: now
        });

        for (const [socket, state] of this.clients) {
            if (now - state.lastPongAt > CLIENT_TIMEOUT_MS) {
                this.log("Dropping stale Vencord connection.");
                socket.terminate();
                continue;
            }

            if (socket.readyState === WebSocket.OPEN)
                socket.send(heartbeat);
        }
    }

    private reportConnectionCount() {
        let connected = 0;
        for (const state of this.clients.values()) {
            if (state.greeted)
                connected++;
        }

        this.onConnectionCountChanged(connected);
    }
}
