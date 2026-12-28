import { EventEmitter } from "node:events";
import { stdout } from "node:process";
export function main(): void {
    const emitter = new Shared<EventEmitter<string>>(new EventEmitter<string>());
    const link = emitter.weak();
    const first = emitter.value.on("a", move((value: string): void => {
        stdout().write(value + "\n");
        const live = link.upgrade();
        if (value === "outer" && live !== null) live.value.emit("a", "inner");
    }));
    const second = emitter.value.once("a", (value: string): void => { stdout().write("once " + value + "\n"); });
    emitter.value.emit("a", "outer");
    first.close();
    second.close();
}
