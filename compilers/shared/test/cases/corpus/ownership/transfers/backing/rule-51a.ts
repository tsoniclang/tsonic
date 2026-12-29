function edit(a: mut<int32>): void { a += 1; }
function visit(x: mut<int32>, f: (x: mut<int32>) => void): void { f(x); }
export function run(): void { let n: int32 = 0; visit(n, (x: mut<int32>) => edit(x)); }