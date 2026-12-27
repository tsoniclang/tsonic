type P = { a: int32; b: int32 };
function edit(a: mut<int32>): void { a += 1; }
export function run(): void { let p: P = { a: 2, b: 3 }; let q: mut<P> = p; edit(q.a); edit(p.a); }