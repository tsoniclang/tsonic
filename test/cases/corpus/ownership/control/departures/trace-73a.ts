import { record, notes } from "./boundary";
class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { record(this.n); } }
function make(n: int32): Item { if (n === 0) throw new Error("no"); return new Item(n); }
function risky(c: boolean): void { if (c) throw new Error("x"); }
function example(): Item { try { return make(1); } finally { risky(false); } }
export function run(): int32[] { try { const a = example(); record(10); } catch { record(-1); } return notes(); }