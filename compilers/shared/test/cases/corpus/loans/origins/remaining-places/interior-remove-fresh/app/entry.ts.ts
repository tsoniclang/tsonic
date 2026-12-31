import { Guard, Mutex, View } from "./guard.ts";

class Map<U> {
    rows: origins<U[], initial>;
    marker: int32;
    constructor(initial: owned<U>) {
        this.rows = [move(initial)];
        this.marker = 4;
    }
    view(this: Map<U>): origins<View, this> {
        return new View(this.marker);
    }
}

function finish(g: owned<Guard<Map<View>>>): void {}

export function read(n: int32): int32 {
    const owner = new Mutex<Map<View>>(new Map<View>(new View(n)));
    let guard = owner.lock();
    const x = guard.value.view();
    finish(move(guard));
    return x.n;
}
