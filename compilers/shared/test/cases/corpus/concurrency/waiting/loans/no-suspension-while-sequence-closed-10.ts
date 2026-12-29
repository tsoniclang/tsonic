function see(n: int32): int32 { return n; }
function* f(): Sequence<int32> { let v: int32 | null = null; try { yield 1; v = 3; } finally { if (v !== null) see(v); } }
export function main(): void {}