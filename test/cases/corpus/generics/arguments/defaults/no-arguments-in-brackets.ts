class Box<T = int32> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
function f(x: Box<>): int32 { return 1; }