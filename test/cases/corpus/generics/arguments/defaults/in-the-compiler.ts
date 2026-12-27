class Box<T = int32> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
const n: int32 = new Box(4).item + new Box<int32>(5).item;
export function run(): int32 { return n; }