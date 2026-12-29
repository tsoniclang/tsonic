function f<T extends | int32 | uint8>(x: T): T { return x; }
export function run(): int32 { return f<int32>(7); }