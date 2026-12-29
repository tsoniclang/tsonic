class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { this.n = 0; } }
function make(n: int32): Item { if (n === 0) throw new Error("no"); return new Item(n); }
function risky(c: boolean): void { if (c) throw new Error("x"); }
export function run(): Item { try { return make(1); } finally { risky(false); } }