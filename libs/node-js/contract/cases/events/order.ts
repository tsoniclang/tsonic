import { EventEmitter, defaultMaxListeners } from "node:events";
import { stdout } from "node:process";

export function main(): void {
    const bus = new EventEmitter<string>();
    if (defaultMaxListeners() !== 10 || bus.getMaxListeners() !== 10) throw new Error("default");
    bus.setMaxListeners(1);
    if (bus.getMaxListeners() !== 1) throw new Error("maximum");
    bus.on("work", (value: string): void => { stdout().write("last " + value + "\n"); });
    bus.prependListener("work", (value: string): void => { stdout().write("first " + value + "\n"); });
    bus.prependOnceListener("work", (value: string): void => { stdout().write("once " + value + "\n"); });
    bus.emit("work", "a");
    bus.emit("work", "b");
    bus.onError((error: Error): void => { stdout().write(error.message + "\n"); });
    if (!bus.emitError(new Error("handled"))) throw new Error("error listener");
    if (bus.eventNames().len() !== 2) throw new Error("names");
    bus.removeAllListeners();
    if (bus.eventNames().len() !== 0) throw new Error("clear");
    bus.setMaxListeners(0);
    bus.on("work", (value: string): void => {});
    bus.on("work", (value: string): void => {});
}
