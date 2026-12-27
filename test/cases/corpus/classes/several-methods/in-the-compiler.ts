class A { f(n: int32): int32 { return n + 1; } f(s: string): int32 { return 10; } static g(n: int32): int32 { return 100; } static g(s: string): int32 { return 200; } }
const a: int32 = new A().f(1) + new A().f("") + A.g(1) + A.g("");
export function run(): int32 { return a; }