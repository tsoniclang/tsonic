type P = { a: int32; b: int32 };
function edit(a: mut<int32>): void { a += 1; }
function size(p: P): int32 { return p.a + p.b; }
export function run(): int32 { let p: P = { a: 2, b: 3 }; const f = () => size(p); edit(p.b); return f(); }