import { EventEmitter, on } from "node:events";
import { stdout } from "node:process";
export async function main(): Task<void> {
    const emitter = new EventEmitter<string>();
    let stream = on(emitter, "row");
    emitter.emit("row", "first");
    emitter.emit("row", "second");
    for await (const row of move(stream)) {
        stdout().write(row + "\n");
        break;
    }
    if (emitter.listenerCount("row") !== 0) throw new Error("listener retained");
}
