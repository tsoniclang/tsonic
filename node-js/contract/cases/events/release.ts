import { drop } from "lang:classes";
import { EventEmitter } from "node:events";
import { stdout } from "node:process";

class OnDrop {
    private readonly ref: Weak<EventEmitter<string>>;

    constructor(emitter: Shared<EventEmitter<string>>) {
        this.ref = emitter.weak();
    }

    touch(): void {}

    @drop
    release(this: mut<OnDrop>): void {
        try {
            const live = this.ref.upgrade();
            if (live !== null && live.value.listenerCount("work") === 0) stdout().write("released\n");
        } catch {}
    }
}

function install(emitter: Shared<EventEmitter<string>>): void {
    const token = new OnDrop(emitter);
    emitter.value.on("work", move((value: string): void => { token.touch(); }));
}

export function main(): void {
    const emitter = new Shared<EventEmitter<string>>(new EventEmitter<string>());
    install(emitter);
    emitter.value.removeAllListeners("work");
    install(emitter);
    emitter.value.removeAllListeners();
    const token = new OnDrop(emitter);
    const link = emitter.value.on("work", move((value: string): void => { token.touch(); }));
    link.close();
}
