// A guard keeps a grant that its constructor receives from a method of the shared object, and a method lends the value.
class Gate {
    private held: uint32;
    constructor() {
        this.held = 0;
    }
    enter(): Grant {
        return new Grant(this);
    }
    count(): uint32 {
        return this.held;
    }
}
class Grant {
    private readonly gate: borrow<Gate, gate>;
    constructor(gate: Gate) {
        this.gate = gate;
    }
    free(): boolean {
        return this.gate.count() === 0;
    }
}
class State<T> {
    readonly gate: Gate;
    readonly data: T;
    constructor(data: owned<T>) {
        this.gate = new Gate();
        this.data = move(data);
    }
}
class Guard<T> {
    private readonly state: borrow<State<T>, state>;
    private readonly grant: origins<Grant, state>;
    constructor(state: State<T>) {
        const grant = state.gate.enter();
        this.grant = move(grant);
        this.state = state;
    }
    value(): borrow<T, this> {
        return this.state.data;
    }
    free(): boolean {
        return this.grant.free();
    }
}
function first(guard: Guard<uint32[]>): borrow<uint32, guard> {
    return guard.value()[0];
}
export function main(): void {
    const numbers = new State<uint32[]>([4, 5]);
    const names = new State<string>("a");
    const one = new Guard<uint32[]>(numbers);
    const two = new Guard<string>(names);
    if (first(one) !== 4 || two.value() !== "a" || !one.free() || !two.free()) {
        throw new Error("guard");
    }
}
