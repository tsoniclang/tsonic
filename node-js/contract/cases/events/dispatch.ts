import { EventEmitter, EventSubscription, eventNames, listenerCount } from "node:events";
import { stdout } from "node:process";

export function main(): void {
    const emitter = new EventEmitter<string>();
    if (emitter.emit("example", "none")) throw new Error("phantom listener");
    const first = emitter.on("example", (value: string): void => { stdout().write("on " + value + "\n"); });
    const second = emitter.once("example", (value: string): void => { stdout().write("once " + value + "\n"); });
    const names = eventNames(emitter);
    if (names.count !== 1 || names[0] !== "example") throw new Error("names");
    if (listenerCount(emitter, "example") !== 2) throw new Error("count");
    const closing = new EventSubscription((): void => { stdout().write("detached\n"); });
    if (closing.isClosed()) throw new Error("early removal");
    closing.close();
    closing.close();
    if (!closing.isClosed()) throw new Error("late removal");
    emitter.emit("example", "a");
    emitter.emit("example", "b");
    first.close();
    first.close();
    second.close();
    if (!first.isClosed() || emitter.listenerCount("example") !== 0) throw new Error("still registered");
    if (emitter.emit("example", "c")) throw new Error("closed listener");
    const err = emitter.onError((error: Error): void => {
        throw new Error("closed error listener");
    });
    err.close();
    err.close();
    if (!err.isClosed()) throw new Error("error listener not removed");
    try { emitter.emitError(new Error("boom")); }
    catch (error) { stdout().write(error.message + "\n"); }
}
