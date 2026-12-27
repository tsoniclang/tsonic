function f(): int32 { let a: int32[] = [1, 3]; a.insert(1, 2); return a[1]; }
const n: int32 = f();
export function run(): int32 { return n; }