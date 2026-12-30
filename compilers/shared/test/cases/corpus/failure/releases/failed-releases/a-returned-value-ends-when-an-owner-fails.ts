import { record, notes } from "./boundary";
class Part {
    n: int32;
    constructor(n: int32) { this.n = n; }
    copy(): Part { return new Part(this.n + 1); }
    @drop end(this: mut<Part>): void { record(this.n); }
}
class State {
    value: Part;
    constructor(n: int32) { this.value = new Part(n); }
    @drop end(this: mut<State>): void { if (this.value.n === 3) { throw new Error("end"); } }
}
function part(n: int32): Part {
    const state = new State(n);
    return state.value.copy();
}
function round(n: int32): void {
    try { const p = part(n); record(10 + p.n); } catch (error) { record(-1); }
}
export function run(): int32[] { round(1); round(3); return notes(); }
