import { record, notes } from "./boundary";
class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { record(this.n); } }
function make(n: int32): Item { if (n === 0) throw new Error("no"); return new Item(n); }
class Pair { a: Item; b: Item; constructor(n: int32) { this.a = make(1); this.b = make(n); } @drop end(this: mut<Pair>): void { record(9); this.a.n = 3; } }
function example(): void { const p = new Pair(2); }
export function run(): int32[] { try { example(); } catch { record(-1); } return notes(); }