function f(n: int32): int32 { return n; }
export function run(): int32 { let n = 1; return f(n++); }