type P = { a: int32; b: int32 };
function edit(a: mut<int32>): void { a += 1; }
function part(p: P): borrow<P, p> { return p; }
export function run(): int32 { let p: P = { a: 2, b: 3 }; const old = p.a; edit(p.a); return old; }