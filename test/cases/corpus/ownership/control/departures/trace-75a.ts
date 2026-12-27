import { record, notes } from "./boundary";
class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { record(this.n); } }
function parse(n: int32): int32 { if (n === 0) throw new Error("parse"); return n; }
function save(a: owned<Item>, b: int32): void { record(5); throw new Error("save"); }
function example(): void { save(new Item(1), parse(0)); }
export function run(): int32[] { try { example(); } catch { record(-1); } return notes(); }