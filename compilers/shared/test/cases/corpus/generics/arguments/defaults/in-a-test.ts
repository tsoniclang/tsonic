class Box<T = int32> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
function ask(x: Box | string): int32 { return is<Box>(x) ? x.item : 0; }
export function run(): int32 { return ask(new Box(4)) + ask("a"); }