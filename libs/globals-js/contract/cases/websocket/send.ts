import { replaceAll } from "common:text";
import { Rc } from "common:rc";
import { WebSocket, WebSocketCloseEvent } from "js:websocket";
import { console } from "js:console";
import { ReadableStream, ReadableStreamSource, ReadableStreamDefaultController } from "js:streams";

function send(endpoint: string, coded: boolean, channel: ReadableStreamDefaultController): void {
    const finished = channel.clone();
    const url = coded ? endpoint.replaceAll("ws:", "http:") : endpoint;
    const socket = new Rc<WebSocket>(new WebSocket(url));
    if (socket.value.url !== endpoint) throw new Error("WebSocket URL");
    const active = socket.clone();
    const opened = socket.value.onOpen(move((): void => {
        if (active.value.readyState() !== WebSocket.OPEN) throw new Error("not open");
        active.value.send("sent");
        let bytes: uint8[] = [1, 8, 255];
        active.value.send(bytes);
        bytes[0] = 99;
        if (coded) active.value.close(3001, "done");
        else active.value.close();
        if (active.value.readyState() !== WebSocket.CLOSING) throw new Error("not closing");
        const before = active.value.bufferedAmount();
        active.value.send("closing");
        active.value.send(bytes);
        if (active.value.bufferedAmount() !== before) throw new Error("queued after close");
    }));
    let removed = socket.value.onClose((event: WebSocketCloseEvent): void => {
        throw new Error("removed close listener called");
    });
    removed.close();
    const expectCode: int32 = coded ? 3001 : 1000;
    const expectText = coded ? "done" : "";
    const closed = socket.value.onClose(move((event: WebSocketCloseEvent): void => {
        if (!event.wasClean || event.code !== expectCode || event.reason !== expectText) {
            throw new Error("close handshake");
        }
        console.log("checked");
        finished.enqueue([1]);
    }));
    if (opened.isClosed() || closed.isClosed() || !removed.isClosed()) throw new Error("subscription");
}

function connect(channel: ReadableStreamDefaultController): void {
    const done = channel.clone();
    const url = "ws://127.0.0.1:0";
    send(url + "/plain", false, channel);
    send(url + "/coded", true, channel);
    const failed = new WebSocket(url + "/refused");
    const errors = failed.onError(move((error: Error): void => {
        if (error.message === "") throw new Error("missing handshake error");
        console.log("checked");
        done.enqueue([1]);
    }));
    if (errors.isClosed()) throw new Error("missing error subscription");
}

export async function main(): Task<void> {
    let source = new ReadableStreamSource();
    source.start = async (controller: ReadableStreamDefaultController): Task<void> => {
        connect(controller);
    };
    const stream = new ReadableStream(move(source));
    const reader = stream.getReader();
    for (let index: uint32 = 0; index < 3; index += 1) {
        const result = await reader.read();
        if (result.done) throw new Error("missing callback");
    }
    await reader.cancel("done");
    reader.releaseLock();
}
