function put(a: mut<int32>, v: int32): void { a = v + 1; }
export function run(): int32 { let n: int32 = 1; put(n, n); return n; }