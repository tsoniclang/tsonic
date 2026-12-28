export function run(): uint32 { let a: int32[] = [1, 2, 3]; a.push(4); a.reserve(10); a.resize(6, 7); const b = a.remove(0); const c = a.pop(); a.clear(); return a.len(); }
export function sum(): int32 { let a: int32[] = [1, 2, 3]; a.push(4); a.resize(6, 7); const b = a.remove(0); const c = a.pop() ?? 0; let s: int32 = 0; for (let i: uint32 = 0; i < a.len(); i += 1) s = s * 10 + a[i]; return s * 100 + b * 10 + c; }
export function outside(i: uint32): int32 { let a: int32[] = [5]; return a[i]; }
export function removed(i: uint32): int32 { let a: int32[] = [5, 6]; const x = a.remove(i); return x * 10 + a[0]; }
export function empty(): boolean { let a: int32[] = []; return a.pop() === null; }