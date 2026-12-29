function put(a: mut<int32>, v: int32): void { a = v + 1; }
export function run(flag: boolean): int32 { let n: int32 = 1; const m: int32 = 5; put(n, flag ? n : m); return n; }