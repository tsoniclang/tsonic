function f(a: int32, b: int32): borrow<int32, a> { return a; }
export function run(): int32 { let n: int32 = 1; let m: int32 = 2; const r: borrow<int32> = f(n, m); m = 3; return r + m; }