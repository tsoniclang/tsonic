class K<T, U = T[]> { items: U; constructor(items: owned<U>) { this.items = move(items); } }
class W<T> { ks: K<T>[]; constructor(ks: owned<K<T>[]>) { this.ks = move(ks); } }
export function run(): int32 { const w = new W<int32>([new K<int32>([1, 2])]); return w.ks[0].items[1]; }