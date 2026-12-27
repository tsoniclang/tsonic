function edit(a: mut<int32>): void { a += 1; }
function update(x: mut<int32>, f: mut<() => void>): void { f(); x++; }
export function run(): void { let n: int32 = 0; let m: int32 = 0; update(n, () => edit(n)); }