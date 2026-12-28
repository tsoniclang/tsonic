import { startsWith } from "common:text";
import { Rc } from "common:rc";
import { WebSocket, WebSocketMessage, WebSocketCloseEvent } from "js:websocket";
import { console } from "js:console";
import { ReadableStream, ReadableStreamSource, ReadableStreamDefaultController } from "js:streams";

function check(condition: boolean, message: string): void {
    if (!condition) throw new Error(message);
}

function checkBytes(actual: Slice<uint8>, expected: Slice<uint8>): void {
    check(actual.len() === expected.len(), "byte count");
    let i: uint32 = 0;
    while (i < expected.len()) {
        check(actual[i] === expected[i], "byte value");
        i += 1;
    }
}

function checkIncomingBytes(data: Slice<uint8>): void {
    check(data.len() === 3, "bytes count");
    check(data[0] === 1, "byte 0");
    check(data[2] === 255, "byte 2");
}

function records(): void {
    check(WebSocket.OPEN === 1, "OPEN");
    check(WebSocket.CLOSING === 2, "CLOSING");
    check(WebSocket.CLOSED === 3, "CLOSED");

    const textRecord = new WebSocketMessage("record");
    check(is<string>(textRecord.data), "text record type");
    if (is<string>(textRecord.data)) {
        check(textRecord.data === "record", "text record data");
    }
    let recordBytes: uint8[] = [1, 2, 255];
    const binaryRecord = new WebSocketMessage(recordBytes);
    check(is<uint8[]>(binaryRecord.data), "binary record type");
    if (is<uint8[]>(binaryRecord.data)) {
        checkBytes(binaryRecord.data, recordBytes);
    }
    const closeRecord = new WebSocketCloseEvent(1000, "done", true);
    check(closeRecord.code === 1000, "close record code");
    check(closeRecord.reason === "done", "close record reason");
    check(closeRecord.wasClean, "close record clean");
}

function checkEarlyFrames(socket: Rc<WebSocket>, endpoint: string): void {
    check(socket.value.url === endpoint + "/", "url");
    check(socket.value.readyState() === WebSocket.CONNECTING, "state connecting");
    check(socket.value.protocol() === "", "protocol");
    check(socket.value.extensions() === "", "extensions");
    check(socket.value.bufferedAmount() === 0, "buffered amount");

    let payload: uint8[] = [4, 5, 6];
    let earlyTextRejected = false;
    try {
        socket.value.send("early");
    } catch (error) {
        earlyTextRejected = error.message.startsWith("ERR_INVALID_STATE:");
        console.log("early");
    }
    check(earlyTextRejected, "early text rejected");

    let earlyBytesRejected = false;
    try {
        socket.value.send(payload);
    } catch (error) {
        earlyBytesRejected = error.message.startsWith("ERR_INVALID_STATE:");
    }
    check(earlyBytesRejected, "early bytes rejected");

    let invalidCloseRejected = false;
    try {
        socket.value.close(2000, "bad");
    } catch (error) {
        invalidCloseRejected = true;
        console.log("invalid");
    }
    check(invalidCloseRejected, "invalid close rejected");

    try {
        socket.value.close(1000, "🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀🚀");
        throw new Error("long close reason accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    let removed = socket.value.onOpen(move((): void => {
        console.log("unexpected");
    }));
    const opened = socket.value.onOpen((): void => { console.log("open"); });
    check(!opened.isClosed(), "opened subscription");
    let after = socket.value.onError((failure: Error): void => { console.log("removed error listener"); });
    after.close();
    if (!after.isClosed() || opened.isClosed()) throw new Error("remove later listener");
    removed.close();
    check(removed.isClosed(), "removed subscription");
}

function subscribeFrames(socket: Rc<WebSocket>, done: ReadableStreamDefaultController): void {
    const finish = done.clone();
    const messages = socket.value.onMessage((event: WebSocketMessage): void => {
        if (is<string>(event.data)) {
            console.log(event.data);
        } else if (is<uint8[]>(event.data)) {
            checkIncomingBytes(event.data);
            console.log("bytes");
        }
    });
    check(!messages.isClosed(), "messages subscription");
    const watch = messages.clone();

    const errors = socket.value.onError((error: Error): void => {
        throw new Error(error.message);
    });
    check(!errors.isClosed(), "error subscription");
    const errorWatch = errors.clone();
    const closing = socket.clone();
    const close = socket.value.onClose(move((event: WebSocketCloseEvent): void => {
        check(event.code === 1000 && event.reason === "", "close event");
        check(event.wasClean, "clean close");
        check(watch.isClosed() && errorWatch.isClosed(), "closed subscriptions");
        check(closing.value.readyState() === WebSocket.CLOSED, "closing state");
        closing.value.send("closed");
        const data: uint8[] = [1, 2];
        closing.value.send(data);
        check(closing.value.bufferedAmount() === 0, "data after close");
        closing.value.close();
        closing.value.close(1000, "again");
        const a = closing.value.onOpen((): void => { console.log("late open"); });
        const b = closing.value.onMessage((item: WebSocketMessage): void => { console.log("late message"); });
        const c = closing.value.onError((failure: Error): void => { console.log("late failure"); });
        const d = closing.value.onClose((closed: WebSocketCloseEvent): void => { console.log("late close"); });
        check(a.isClosed() && b.isClosed() && c.isClosed() && d.isClosed(), "late subscriptions");
        console.log("closed");
        finish.close();
    }));
    check(!close.isClosed(), "close subscription");
}

function setupFrames(done: ReadableStreamDefaultController): void {
    const endpoint = "ws://127.0.0.1:0";
    const socket = new Rc<WebSocket>(new WebSocket(endpoint));
    checkEarlyFrames(socket, endpoint);
    subscribeFrames(socket, done);
}

export async function main(): Task<void> {
    records();
    let source = new ReadableStreamSource();
    source.start = move(async (controller: ReadableStreamDefaultController): Task<void> => {
        const done = controller.clone();
        setupFrames(done);
    });
    const stream = new ReadableStream(move(source));
    const reader = stream.getReader();
    const result = await reader.read();
    if (!result.done) throw new Error("unexpected data");
    reader.releaseLock();
}
