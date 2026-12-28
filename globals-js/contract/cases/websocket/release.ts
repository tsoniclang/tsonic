import { drop } from "lang:classes";
import { WebSocket, WebSocketMessage, WebSocketCloseEvent } from "js:websocket";
import { ReadableStream, ReadableStreamSource, ReadableStreamDefaultController } from "js:streams";
import { console } from "js:console";

class Note {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }

    show(): void { console.log("called " + this.name); }

    @drop
    release(this: mut<Note>): void {
        try { console.log("released " + this.name); } catch {}
    }
}

function connect(done: ReadableStreamDefaultController): void {
    const socket = new WebSocket("ws://127.0.0.1:0");
    const unused = new Note("removed");
    let token = socket.onMessage(move((message: WebSocketMessage): void => { unused.show(); }));
    token.close();
    token.close();
    const opened = new Note("opened");
    socket.onOpen(move((): void => { opened.show(); }));
    const error = new Note("no error");
    socket.onError(move((failure: Error): void => { error.show(); }));
    const finished = done.clone();
    const closed = new Note("closed");
    socket.onClose(move((event: WebSocketCloseEvent): void => {
        closed.show();
        finished.close();
    }));
}

export async function main(): Task<void> {
    let source = new ReadableStreamSource();
    source.start = async (controller: ReadableStreamDefaultController): Task<void> => {
        connect(controller);
    };
    const stream = new ReadableStream(move(source));
    const reader = stream.getReader();
    const result = await reader.read();
    if (!result.done) throw new Error("unexpected data");
    reader.releaseLock();
}
