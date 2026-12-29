type P = { a: int32; b: int32 };
function edit(a: mut<int32>): void { a += 1; }
function read(n: int32): void {}
export function run(): void { let p: P = { a: 2, b: 3 }; const f = () => p.a; edit(p.a); read(f()); }