class Box<T> { n: int32; constructor(item: T) { this.n = 1; } constructor(item: T, n: int32) { this.n = n; } }
export function f(): int32 { return new Box<int32>("a").n; }