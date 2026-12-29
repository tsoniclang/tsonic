class Item { n: int32; constructor(n: int32) { this.n = n; } }
export function run(all: mut<(Item | string | int32)[]>): void { all.push(new Item(1)); all.push("x"); all.push(int32(2)); }