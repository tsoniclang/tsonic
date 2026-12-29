import { AsyncSequence } from "lang:sequences";
import { EventEmitter, on, EventSubscription } from "node:events";
import { setImmediate } from "node:timers/promises";
import { stdout } from "node:process";

function subscribe(): EventSubscription {
    const emitter = new EventEmitter<string>();
    return emitter.on("unused", (value: string): void => {});
}

async function gather(rows: owned<AsyncSequence<string>>): Task<string> {
    let text = "";
    let seen = 0;
    for await (const row of move(rows)) {
        text += row;
        seen += 1;
        if (seen === 3) return text;
    }
    throw new Error("stream ended early");
}

export async function main(): Task<void> {
    const token = subscribe();
    if (token.isClosed()) throw new Error("token closed early");
    token.close();
    token.close();
    if (!token.isClosed()) throw new Error("token not closed");
    const emitter = new EventEmitter<string>();
    let items = on(emitter, "row");
    emitter.emit("row", "a");
    emitter.emit("row", "b");
    const pending = gather(move(items));
    await setImmediate();
    emitter.emit("row", "c");
    const text = await move(pending);
    if (text !== "abc") throw new Error("wrong rows");
    if (emitter.listenerCount("row") !== 0) throw new Error("listener retained");
    stdout().write("event-life ok\n");
}
