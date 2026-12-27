function see(n: int32): int32 { return n; }
function* f(): Sequence<int32> { let v: int32 | null = 3; try { v = 4; yield 1; } finally { see(v); } }
export function main(): void {}