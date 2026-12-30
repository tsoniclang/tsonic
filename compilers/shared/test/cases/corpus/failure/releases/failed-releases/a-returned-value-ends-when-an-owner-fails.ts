import { record, notes } from "./boundary";
class Part {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Part>): void { record(this.n); }
}
function* items(n: owned<int32>): Sequence<int32> {
    try { yield n; } finally { if (n === 3) { throw new Error("close"); } }
}
function part(n: int32): Part {
    for (const i of items(n)) {
        if (n === 5) { return new Part(i + 2); }
        return new Part(i + 1);
    }
    return new Part(0);
}
function round(n: int32): void {
    try { const p = part(n); record(10 + p.n); } catch (error) { record(-1); }
}
export function run(): int32[] { round(1); round(3); round(5); return notes(); }
