class Box<T = int32> { item: T; constructor(item: owned<T>) { this.item = move(item); } static zero(): Box { return new Box(0); } }
export function run(): int32 { return Box.zero().item; }