class A { private f(n: int16): int32 { return 1; } f(n: uint16): int32 { return 2; } }
export function run(): int32 { return new A().f(1); }