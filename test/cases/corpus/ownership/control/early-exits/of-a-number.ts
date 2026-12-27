function f(x: int32 | null): int32 { if (x === null ? true : x !== null) return 1; return 2; }
export function run(): int32 { return f(null) * 10 + f(3); }