# vscode-vencord-presence

A VS Code companion extension for reliable Discord Rich Presence through a local Vencord plugin.

## Architecture

The VS Code extension owns a loopback-only WebSocket server. The Vencord plugin connects to it from Discord and receives editor activity updates.

```text
VS Code extension  <-- ws://127.0.0.1:43821 -->  Vencord plugin  -->  Discord activity
```

Protocol messages are versioned so either half can be updated without silently breaking the other.

## Current milestone

The VS Code side currently:

- starts automatically after VS Code finishes starting;
- listens only on `127.0.0.1`;
- tracks the active filename, language, workspace, and activity start time;
- lets filename/workspace/language sharing be disabled independently;
- sends heartbeats and drops stale clients;
- exposes a status-bar connection indicator;
- resends the current activity when a Vencord client reconnects.

The Vencord companion is the next milestone.

## Development

```bash
npm install
npm run compile
```

Open the repository in VS Code and press `F5` to launch an Extension Development Host.

The default port is `43821`. It can be changed under **VS Code Vencord Presence** settings.
