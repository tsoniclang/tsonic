function change(x: mut<int32>): int32 { x = 2; return 1; }
export function f(): int32 { let x: int32 = 1; x += change(x); return x; }