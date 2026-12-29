class A { f<T>(a: T): int32 { return 1; } f(a: int32): int32 { return 2; } }
export function run(): int32 { return new A().f<int32>(3); }