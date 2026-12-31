import { Guard, Mutex, View } from "./guard.ts";

class Map<U> {
    rows: origins<U[], initial>;
    marker: int32;
    constructor(initial: owned<U>) {
        this.rows = [move(initial)];
        this.marker = 4;
    }
    pair(this: mut<Map<U>>): origins<{ stored: U, fresh: View }, this> {
        const stored = this.rows.remove(0);
        return { stored: move(stored), fresh: new View(this.marker) };
    }
}

function finish(g: owned<Guard<Map<View>>>): void {}

export function read(n: int32): int32 {
    const owner = new Mutex<Map<View>>(new Map<View>(new View(n)));
    let guard = owner.lock();
    const pair = guard.value.pair();
    finish(move(guard));
    return pair.stored.n;
}
