import { Guard, Mutex, View } from "./guard.ts";

class Map<U> {
    rows: origins<U[], initial>;
    marker: int32;
    constructor(initial: owned<U>) {
        this.rows = [move(initial)];
        this.marker = 4;
    }
    remove(this: mut<Map<U>>): origins<U | null, this> {
        return this.rows.remove(0);
    }
}

function finish(g: owned<Guard<Map<View>>>): void {}

export function read(n: int32): int32 {
    const owner = new Mutex<Map<View>>(new Map<View>(new View(n)));
    let guard = owner.lock();
    const x = guard.value.remove();
    if (x === null) { throw new Error("empty"); }
    finish(move(guard));
    return x.n;
}
