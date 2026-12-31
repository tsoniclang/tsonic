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
import { Send } from "lang:capabilities";
class Box<T> {
    slot: { value: T } | null;
    constructor() { this.slot = null; }
}
function extract<T extends Send>(s: State<Box<T>>): T {
    let g = s.hold();
    const result = replace(g.value.slot, null);
    if (result === null) { throw new Error("empty"); }
    const { value } = move(result);
    return move(value);
}

export function run(): int32 {
    let box = new Box<int32>();
    box.slot = { value: 17 };
    const s = new State<Box<int32>>(move(box));
    return extract<int32>(s);
}
