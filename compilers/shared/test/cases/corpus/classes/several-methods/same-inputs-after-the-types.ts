class Box<T> { f(item: T): int32 { return 1; } f(item: int32): int32 { return 2; } }
export function run(b: Box<string>): int32 { return b.f(1); }
export function f(b: Box<int32>): int32 { return b.f(1); }