class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { this.n = 0; } }
function make(n: int32): Item { if (n === 0) throw new Error("no"); return new Item(n); }
class Pair { a: Item; b: Item; constructor(n: int32) { this.a = make(1); this.b = make(n); } @drop end(this: mut<Pair>): void { this.a.n = 3; } }
export function run(): void { const p = new Pair(2); }