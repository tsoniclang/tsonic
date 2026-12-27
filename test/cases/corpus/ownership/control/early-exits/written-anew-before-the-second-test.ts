function f(x0: int32 | null): int32 { let x = x0; if (x === null) { x = 4; } if (x === null ? false : x === 4) return 1; return 2; }
export function run(): int32 { return f(null) * 10 + f(3); }