class Item { n: int32; constructor(n: int32) { this.n = n; } }
export function run(all: mut<Item[]>, item: owned<Item>): int32 { all.push(item); all.push(move(item)); return item.n; }