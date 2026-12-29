import { WebSocket } from "js:websocket";
import { console } from "js:console";
import { ReadableStream } from "js:streams";

export async function main(): Task<void> {
    const socket = new WebSocket("ws://127.0.0.1:0");
    const first = socket.onOpen((): void => {
        throw new Error("listener failure");
    });
    const last = socket.onOpen((): void => {
        console.log("later open listener");
    });
    // Stay in main until the failed listener reaches the uncaught error path.
    const stream = new ReadableStream();
    const reader = stream.getReader();
    await reader.read();
    throw new Error("missing listener error");
}
