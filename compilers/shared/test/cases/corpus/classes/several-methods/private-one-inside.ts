class A { private f(n: int32): int32 { return n; } f(s: string): int32 { return this.f(7) + 1; } }
export function run(): int32 { return new A().f(""); }