class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { this.n = 0; } }
function parse(n: int32): int32 { if (n === 0) throw new Error("parse"); return n; }
function save(a: owned<Item>, b: int32): void { throw new Error("save"); }
export function run(): void { save(new Item(1), parse(0)); }