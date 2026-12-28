import { WebSocket, console, WebSocketCloseEvent, ReadableStream } from "js:globals";

export async function main(): Task<void> {
    const socket = new WebSocket("ws://127.0.0.1:0");
    const first = socket.onClose((value: WebSocketCloseEvent): void => {
        throw new Error("listener failure");
    });
    const last = socket.onClose((value: WebSocketCloseEvent): void => {
        console.log("later close listener");
    });
    // Stay in main until the failed listener reaches the uncaught error path.
    const stream = new ReadableStream();
    const reader = stream.getReader();
    await reader.read();
    throw new Error("missing listener error");
}
