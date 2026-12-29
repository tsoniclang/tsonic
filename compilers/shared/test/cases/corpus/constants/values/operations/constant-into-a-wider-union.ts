class Item { n: int32; constructor(n: int32) { this.n = n; } }
const item: Item | string = new Item(8);
function number(v: Item | string | null): int32 { return is<Item>(v) ? v.n : 0; }
const result = number(item);
export function run(): int32 { return result; }