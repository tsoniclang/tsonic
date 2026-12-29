function f(l: int32[]): int32 { const [a, b] = l; return a + b; }
export function run(): int32 { return f([1]); }