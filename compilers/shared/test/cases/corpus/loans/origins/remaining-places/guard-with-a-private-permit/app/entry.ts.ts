import { operators } from "lang:arithmetic";
import { Key, Permit, enter, Data } from "./native.ts";
import { enclose, UnsafeCell, inspect, access } from "lang:cell";
import { unsafe } from "lang:unsafe";
class State {
    readonly key: Key;
    readonly data: UnsafeCell<Data>;
    constructor(x: owned<Data>) { this.key = new Key(); this.data = enclose(move(x)); }
}
class Guard {
    private readonly state: borrow<State, state>;
    private permit: origins<Permit, state>;
    constructor(state: State) { this.permit = enter(state.key); this.state = state; }
    [operators.deref](this: Guard): borrow<Data, this> { return unsafe(() => inspect(this.state.data)); }
    [operators.derefMut](this: mut<Guard>): mut<Data, this> { return unsafe(() => access(this.state.data)); }
}

export function run(g: mut<Guard>): int32 {
    const item = g.value.rows.take();
    if (g.value.empty()) { return item.run(); }
    return 0;
}
