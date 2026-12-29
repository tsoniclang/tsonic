import { EventEmitter, once } from "node:events";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const emitter = new EventEmitter<string>();
    const first = once(emitter, "word");
    const second = once(emitter, "word");
    if (emitter.listenerCount("word") !== 2) throw new Error("listeners missing");
    emitter.emit("word", "both");
    const a = await move(first);
    const b = await move(second);
    if (emitter.listenerCount("word") !== 0) throw new Error("once retained");
    stdout().write(a + "/" + b + "\n");
}
