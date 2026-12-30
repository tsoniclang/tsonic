import { record as note, notes } from "./boundary";
class Held { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Held>): void { note(this.n); } }
function make(n: int32): Held {
    if (n > 5) { throw new Error("large"); }
    return new Held(n);
}
function twice(n: int32): void {
    const rest = new Held(n * 10);
    make(n);
    make(n + 1);
    note(0);
}
export function run(): int32[] {
    twice(1);
    try { twice(5); } catch { note(9); }
    return notes();
}
