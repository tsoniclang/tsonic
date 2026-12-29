import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { EventEmitter } from "node:events";
import { stdout } from "node:process";

export function main(): void {
    const emitter = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const secondCalls = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const counter = secondCalls.clone();
    const next = emitter.value.on("detach", move((value: string): void => {
        counter.value.store(counter.value.load() + 1);
    }));
    const first = emitter.value.prependListener("detach", move((value: string): void => {
        next.close();
    }));
    emitter.value.emit("detach", "now");
    emitter.value.emit("detach", "again");
    if (secondCalls.value.load() !== 1) throw new Error("detached listener order");
    first.close();
    const link = emitter.downgrade();
    emitter.value.on("item", move((value: string): void => {
        const live = link.upgrade();
        if (live !== null) live.value.removeAllListeners("item");
        stdout().write("first\n");
    }));
    emitter.value.on("item", (value: string): void => { stdout().write("second\n"); });
    emitter.value.emit("item", "run");
    if (emitter.value.emit("item", "again")) throw new Error("removed listeners ran");
    emitter.value.on("throw", (value: string): void => { throw new Error("stop"); });
    emitter.value.on("throw", (value: string): void => { stdout().write("unexpected\n"); });
    try { emitter.value.emit("throw", "x"); }
    catch (error) { stdout().write(error.message + "\n"); }
}
