import { replaceAll } from "common:text";
import { WebSocket } from "js:websocket";
import { console } from "js:console";
import { ReadableStream } from "js:streams";

export async function main(): Task<void> {
    const endpoint = "ws://127.0.0.1:0";
    for (const scheme of ["https:", "wss:"]) {
        let refused = false;
        try { const blocked = new WebSocket(endpoint.replaceAll("ws:", scheme)); }
        catch (error) { refused = error.message === "ERR_TLS_UNAVAILABLE: TLS is not part of the library"; }
        if (!refused) throw new Error("secure transport");
    }
    const socket = new WebSocket(endpoint);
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
