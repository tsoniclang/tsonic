import { record, notes } from "./boundary";
class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { record(this.n); } }
function example(): void { let a = new Item(1); let b = new Item(2); a = new Item(3); }
export function run(): int32[] { try { example(); } catch { record(-1); } return notes(); }