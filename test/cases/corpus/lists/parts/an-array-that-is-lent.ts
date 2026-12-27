function f(l: int32[3]): int32 { const [a, , c] = l; return a * 10 + c; }
export function run(): int32 { return f([1, 2, 3]); }