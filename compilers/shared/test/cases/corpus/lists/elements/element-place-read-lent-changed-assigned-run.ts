class Item { n: int32; constructor(n: int32) { this.n = n; } raise(this: mut<Item>): void { this.n += 1; } }
function work(all: mut<Item[]>, i: int32): int32 { all[0].n = 3; all[0].raise(); all[1] = new Item(i); const item: borrow<Item> = all[0]; return item.n + all[1].n; }
export function run(i: int32): int32 { let all: Item[] = [new Item(1), new Item(2)]; return work(all, i); }