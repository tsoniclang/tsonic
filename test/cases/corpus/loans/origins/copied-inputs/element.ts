function put(a: mut<int32>, v: int32): void { a = v + 1; }
export function run(): int32 { let a: int32[] = [1, 2]; put(a[0], a[0]); return a[0]; }