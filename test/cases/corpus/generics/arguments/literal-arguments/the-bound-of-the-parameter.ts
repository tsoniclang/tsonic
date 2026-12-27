class Item { n: int32; constructor(n: int32) { this.n = n; } }
function count<T extends ImplicitlyCopyable>(xs: T[]): uint32 { return xs.count; }
export function run(): uint32 { return count([new Item(1)]); }