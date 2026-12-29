import { timeoutWait } from "common:timers";
import { drop } from "lang:classes";
import { Registry, apply, cancel, log, submit } from "./edge";

function nested(n: int32): int32 {
    if (n === 0) {
        return 3;
    }
    if (n < 0) {
        throw new Error("negative");
    }
    return 1 + apply(nested, n - 1);
}

class Held {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
    use(): void {
        log(100 + this.n);
    }
    @drop end(this: mut<Held>): void {
        log(this.n);
    }
}

async function retire(first: owned<() => void>, second: owned<() => void>): Task<void> {
    let registry = new Registry();
    await timeoutWait(1, true);
    try {
        submit(registry, move(second));
    } finally {
        cancel(move(first));
    }
}

export function main(): void {
    log(apply(nested, 2));
    try {
        log(apply(nested, -1));
    } catch (e) {
        if (e.message !== "negative") {
            throw move(e);
        }
        log(6);
    }
    const a = new Held(7);
    const b = new Held(8);
    retire(
        move(() => a.use()),
        move(() => b.use()),
    );
    log(9);
}
