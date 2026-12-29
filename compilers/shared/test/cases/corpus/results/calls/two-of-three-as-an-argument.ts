function f(n: int32) { if (n === 0) return "str"; if (n === 1) return true; return 2; }
function use(x: int32): int32 { return x; }
export function run(): int32 { return use(f(1)); }