function f(x: int32 | null): int32 { return x ?? 9; }
export function run(): int32 { let r: int32 | null = null; r ??= f(r); return r; }