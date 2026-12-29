import { record, notes } from "./boundary";
class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { record(this.n); } }
function* steps(): Sequence<int32> { try { yield 1; } finally { record(7); throw new Error("end"); } }
function example(): void { const a = new Item(1); for (const x of steps()) { const y = x; } }
export function run(): int32[] { try { example(); } catch { record(-1); } return notes(); }