import { operators } from "lang:arithmetic";
import { Key, Permit, enter } from "./native.ts";
import { enclose, UnsafeCell, inspect, access } from "lang:cell";
import { unsafe } from "lang:unsafe";
class State<T> {
    readonly key: Key;
    readonly data: UnsafeCell<T>;
    constructor(x: owned<T>) { this.key = new Key(); this.data = enclose(move(x)); }
    hold(this: State<T>): origins<Guard<T>, this> { return new Guard<T>(this); }
}
class Guard<T> {
    private readonly state: borrow<State<T>, state>;
    private permit: origins<Permit, state>;
    constructor(state: State<T>) { this.permit = enter(state.key); this.state = state; }
    [operators.deref](this: Guard<T>): borrow<T, this> { return unsafe(() => inspect(this.state.data)); }
    [operators.derefMut](this: mut<Guard<T>>): mut<T, this> { return unsafe(() => access(this.state.data)); }
}

import { replace } from "lang:storage";
class Box<T> {
    slot: { value: T } | null;
    constructor() { this.slot = null; }
}
class View {
    n: borrow<int32, n>;
    constructor(n: int32) { this.n = n; }
}
export function run(): void {
    let n: int32 = 7;
    const owner = new State<Box<View>>(new Box<View>());
    {
        let guard = owner.hold();
        guard.value.slot = { value: new View(n) };
    }
    let g = owner.hold();
    const item = replace(g.value.slot, null);
    if (item === null || item.value.n !== 7) { throw new Error("lost"); }
}
