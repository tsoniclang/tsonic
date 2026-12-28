import { WebSocket, console, ReadableStream } from "js:globals";

export async function main(): Task<void> {
    const endpoint = "ws://127.0.0.1:0";
    const socket = new WebSocket(endpoint.replaceAll("ws:", "https:"));
    if (socket.url !== endpoint.replaceAll("ws:", "wss:") + "/") throw new Error("secure URL");
    const first = socket.onError((value: Error): void => {
        throw new Error("listener failure");
    });
    const last = socket.onError((value: Error): void => {
        console.log("later connection listener");
    });
    socket.close();
    // Stay in main until the failed listener reaches the uncaught error path.
    const stream = new ReadableStream();
    const reader = stream.getReader();
    await reader.read();
    throw new Error("missing listener error");
}
