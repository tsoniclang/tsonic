import { WebSocketMessage, WebSocketCloseEvent } from "js:websocket";

export function main(): void {
    const message = new WebSocketMessage("ok");
    const closed = new WebSocketCloseEvent(1000, "done", true);
    if (closed.code !== 1000 || !closed.wasClean) throw new Error("close");
    if (!is<string>(message.data)) throw new Error("message");
}
