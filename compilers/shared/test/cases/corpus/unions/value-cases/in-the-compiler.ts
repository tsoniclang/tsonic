function f(n: int32): int32 { switch (n + 1) { case 1: return 10; default: return 20; } }
const a: int32 = f(0);
export function run(): int32 { return a; }