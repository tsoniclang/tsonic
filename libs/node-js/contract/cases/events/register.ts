import { Rc } from "common:rc";
import { EventEmitter } from "node:events";
import { stdout } from "node:process";

export function main(): void {
    const emitter = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const link = emitter.downgrade();
    const first = emitter.value.once("ping", move((value: string): void => {
        stdout().write(value + "\n");
        const live = link.upgrade();
        if (live === null) throw new Error("no emitter");
        const next = live.value.once("ping", (later: string): void => {
            stdout().write(later + "\n");
        });
        if (next.isClosed()) throw new Error("new subscription");
    }));
    emitter.value.emit("ping", "first");
    stdout().write("between\n");
    emitter.value.emit("ping", "second");
    emitter.value.emit("ping", "third");
    first.close();
}
