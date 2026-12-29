import { operators } from "lang:arithmetic";
import { ThreadBound, MustNotSuspend } from "lang:capabilities";
import { drop } from "lang:classes";
import { Word, init, compareExchange, store } from "lang:atomic";
import { UnsafeCell, enclose, inspect, access } from "lang:cell";
import { unsafe } from "lang:unsafe";

class Storage {
    readonly held: Word<boolean>;
    readonly slot: UnsafeCell<uint32>;
    constructor() {
        this.held = init<boolean>(false);
        this.slot = enclose<uint32>(0);
    }
}

class Grant implements MustNotSuspend, ThreadBound {
    private readonly data: borrow<Storage, data>;
    constructor(data: Storage) {
        if (compareExchange<boolean, 1, 0>(data.held, false, true)) {
            throw new Error("Busy");
        }
        this.data = data;
    }
    [operators.deref](this: Grant): borrow<uint32, this> {
        return unsafe(() => inspect(this.data.slot));
    }
    [operators.derefMut](this: mut<Grant>): mut<uint32, this> {
        return unsafe(() => access(this.data.slot));
    }
    @drop unlock(this: mut<Grant>): void {
        store<boolean, 2>(this.data.held, false);
    }
}

// A predicate consumes an exclusive reborrow. The waiting primitive
// must return with exactly the same grant, including on failure.
function until(g: mut<Grant>, wait: (x: mut<Grant>) => void): void {
    while (g.value === 0) {
        wait(g);
    }
}
export function main(): void {
    const state = new Storage();
    let g = new Grant(state);
    until(g, (x: mut<Grant>): void => {
        x.value = 1;
    });
    if (g.value !== 1) {
        throw new Error("Predicate");
    }
}
