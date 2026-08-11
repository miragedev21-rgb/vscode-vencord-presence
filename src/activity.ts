import path from "node:path";
import * as vscode from "vscode";

import type { EditorActivity } from "./protocol";

export function collectEditorActivity(startedAt: number): EditorActivity | null {
    const editor = vscode.window.activeTextEditor;
    if (!editor)
        return null;

    const config = vscode.workspace.getConfiguration("vscodeVencordPresence");
    const document = editor.document;
    const activity: EditorActivity = { startedAt };

    if (config.get<boolean>("sendFileName", true))
        activity.fileName = path.basename(document.fileName);

    if (config.get<boolean>("sendLanguage", true))
        activity.language = document.languageId;

    if (config.get<boolean>("sendWorkspace", true)) {
        const workspaceFolder = vscode.workspace.getWorkspaceFolder(document.uri);
        if (workspaceFolder)
            activity.workspace = workspaceFolder.name;
    }

    return activity;
}
