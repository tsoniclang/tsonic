function f(): int32 { return 1; }
export function run(a: int32): int32 { switch (a) { case f(): return 1; default: return 2; } }