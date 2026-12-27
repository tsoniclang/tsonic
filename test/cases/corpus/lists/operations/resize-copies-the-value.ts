class Plain implements Copyable { n: int32; constructor(n: int32) { this.n = n; } }
class Item { n: int32; constructor(n: int32) { this.n = n; } }
export function run(a: mut<Plain[]>, b: mut<Item[]>, plain: Plain, item: Item): void { a.resize(3, plain); b.resize(3, item); }