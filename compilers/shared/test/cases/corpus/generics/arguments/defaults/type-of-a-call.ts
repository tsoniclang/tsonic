class Box<T = int32> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
function plain<T>(x: owned<T>): T { return move(x); }
export function run(): int32 { return plain<Box>(new Box(9)).item; }