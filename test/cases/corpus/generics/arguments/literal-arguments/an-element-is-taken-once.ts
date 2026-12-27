class Item { n: int32; constructor(n: int32) { this.n = n; } }
function count<T>(xs: T[]): uint32 { return xs.count; }
export function run(): uint32 { const a = new Item(1); return count([move(a), move(a)]); }