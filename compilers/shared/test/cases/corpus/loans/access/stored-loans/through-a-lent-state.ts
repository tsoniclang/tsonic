import { operators } from "lang:arithmetic";
import { UnsafeCell, access, enclose, inspect } from "lang:cell";
import { unsafe } from "lang:unsafe";

class Turns {
    n: int32;
    constructor() {
        this.n = 0;
    }
    add(this: mut<Turns>, x: int32): void {
        this.n += x;
    }
}

class State {
    readonly turns: UnsafeCell<Turns>;
    constructor() {
        this.turns = enclose(new Turns());
    }
}

// The guard holds a loan of the state, and its loans reach the cell behind that loan.
class Guard {
    private readonly state: borrow<State, state>;
    constructor(state: State) {
        this.state = state;
    }
    [operators.deref](this: Guard): borrow<Turns, this> {
        return unsafe(() => inspect(this.state.turns));
    }
    [operators.derefMut](this: mut<Guard>): mut<Turns, this> {
        return unsafe(() => access(this.state.turns));
    }
}

class Later {
    turns: mut<Turns, turns>;
    constructor(turns: mut<Turns>) {
        this.turns = turns;
    }
}

export function run(): string {
    const state = new State();
    {
        let guard = new Guard(state);
        guard.value.add(1);
        let later = new Later(guard.value);
        later.turns.add(10);
        later.turns.add(100);
    }
    const second = new Guard(state);
    const read: borrow<Turns> = second.value;
    return `${read.n} ${second.value.n}`;
}
