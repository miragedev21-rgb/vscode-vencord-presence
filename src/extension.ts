import * as vscode from "vscode";

import { collectEditorActivity } from "./activity";
import { DEFAULT_PORT } from "./protocol";
import { PresenceServer } from "./server";

let server: PresenceServer | undefined;
let connectionCount = 0;
let activeDocumentKey: string | undefined;
let activityStartedAt = Date.now();
let currentPort = DEFAULT_PORT;

export async function activate(context: vscode.ExtensionContext) {
    const output = vscode.window.createOutputChannel("VS Code Vencord Presence");
    const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 10);

    status.command = "vscodeVencordPresence.showStatus";
    status.tooltip = "VS Code Vencord Presence connection status";
    status.show();

    const log = (message: string) => {
        output.appendLine(`[${new Date().toISOString()}] ${message}`);
    };

    const updateStatus = () => {
        if (!server) {
            status.text = "$(error) Vencord Presence";
            status.tooltip = `WebSocket server is not running on port ${currentPort}. Click for details.`;
            return;
        }

        if (connectionCount > 0) {
            status.text = "$(broadcast) Vencord Presence";
            status.tooltip = `Connected to ${connectionCount} Vencord client${connectionCount === 1 ? "" : "s"} on port ${currentPort}.`;
            return;
        }

        status.text = "$(radio-tower) Vencord Presence";
        status.tooltip = `Waiting for Vencord on 127.0.0.1:${currentPort}.`;
    };

    const publishActivity = () => {
        const editor = vscode.window.activeTextEditor;
        const nextDocumentKey = editor?.document.uri.toString();

        if (nextDocumentKey !== activeDocumentKey) {
            activeDocumentKey = nextDocumentKey;
            activityStartedAt = Date.now();
        }

        server?.setActivity(collectEditorActivity(activityStartedAt));
    };

    const startServer = async () => {
        await server?.stop();
        server = undefined;
        connectionCount = 0;

        currentPort = vscode.workspace
            .getConfiguration("vscodeVencordPresence")
            .get<number>("port", DEFAULT_PORT);

        const nextServer = new PresenceServer(
            currentPort,
            log,
            count => {
                connectionCount = count;
                updateStatus();
            }
        );

        try {
            await nextServer.start();
            server = nextServer;
            updateStatus();
            publishActivity();
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            log(`Failed to start local WebSocket server: ${message}`);
            updateStatus();
            void vscode.window.showErrorMessage(
                `VS Code Vencord Presence could not listen on port ${currentPort}: ${message}`
            );
        }
    };

    context.subscriptions.push(
        output,
        status,
        vscode.commands.registerCommand("vscodeVencordPresence.showStatus", () => {
            const message = server
                ? connectionCount > 0
                    ? `Connected to Vencord on 127.0.0.1:${currentPort}.`
                    : `Listening on 127.0.0.1:${currentPort}; waiting for Vencord.`
                : `The local presence server is not running on port ${currentPort}.`;

            void vscode.window.showInformationMessage(message);
        }),
        vscode.window.onDidChangeActiveTextEditor(() => publishActivity()),
        vscode.workspace.onDidChangeWorkspaceFolders(() => publishActivity()),
        vscode.workspace.onDidChangeConfiguration(event => {
            if (!event.affectsConfiguration("vscodeVencordPresence"))
                return;

            if (event.affectsConfiguration("vscodeVencordPresence.port"))
                void startServer();
            else
                publishActivity();
        })
    );

    activeDocumentKey = vscode.window.activeTextEditor?.document.uri.toString();
    activityStartedAt = Date.now();
    await startServer();
}

export async function deactivate() {
    await server?.stop();
    server = undefined;
}
