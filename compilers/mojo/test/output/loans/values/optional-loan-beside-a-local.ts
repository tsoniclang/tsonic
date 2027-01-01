// A local loan is an optional input, or a local value where the input is absent.
class State {
    readonly n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
function joined(left: State | null, right: State | null): int32 {
    const normal = new State(1);
    const one: borrow<State> = left === null ? normal : left;
    const two: borrow<State> = right ?? normal;
    return one.n * 10 + two.n;
}
function chosen(states: State[], at: uint32): int32 {
    const normal = new State(7);
    const found: borrow<State | null> = at < states.len() ? states[at] : null;
    const state: borrow<State> = found === null ? normal : found;
    return state.n;
}
export function main(): void {
    const three = new State(3);
    if (joined(three, null) !== 31 || joined(null, three) !== 13) {
        throw new Error("joined");
    }
    const states: State[] = [new State(4)];
    if (chosen(states, 0) !== 4 || chosen(states, 1) !== 7) {
        throw new Error("chosen");
    }
}
