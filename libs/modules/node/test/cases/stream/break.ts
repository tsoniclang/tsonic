import { startsWith, toBytes } from "common:text";
import { Rc } from "common:rc";
import { AsyncSequence } from "lang:sequences";
import { EventEmitter, once } from "node:events";
import { Readable } from "node:stream";
import { stdout } from "node:process";

async function* source(): AsyncSequence<uint8[]> {
    try {
        const data: uint8[] = [1];
        yield move(data);
        stdout().write("pulled too soon\n");
    } finally { stdout().write("closed\n"); }
}

async function* held(events: owned<Rc<EventEmitter<string>>>): AsyncSequence<uint8[]> {
    try {
        const pending = once(events.value, "continue");
        events.value.emit("next", "ready");
        const text = await move(pending);
        yield text.toBytes();
        stdout().write("pulled after close\n");
    } finally {
        events.value.emit("finish", "released");
    }
}

async function closeDuringNext(): Task<void> {
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const entered = once(events.value, "next");
    const finished = once(events.value, "finish");
    const reader = Readable.from(held(events.clone()));
    const pending = reader.read();
    if (await move(entered) !== "ready") throw new Error("missing pull");
    reader.close();
    events.value.emit("continue", "late");
    try {
        const item = await move(pending);
        throw new Error("closed reader delivered an item");
    } catch (error) {
        if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:")) throw move(error);
    }
    if (await move(finished) !== "released") throw new Error("missing cleanup");
}

export async function main(): Task<void> {
    await closeDuringNext();
    const reader = Readable.from(source());
    for await (const chunk of reader.values()) {
        stdout().write("first\n");
        break;
    }
    if (!reader.isClosed()) throw new Error("still open");
}
