function edit(a: mut<int32>): void { a += 1; }
function editPart(a: mut<int32>): mut<int32, a> { return a; }
export function run(): int32 { let a: int32 = 3; let q = editPart(a); edit(q); return q; }