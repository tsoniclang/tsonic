class Item { n: int32; constructor(n: int32) { this.n = n; } }
export function run(all: mut<(Item | string | int32)[]>): void { all.add(new Item(1)); all.add("x"); all.add(int32(2)); }