function made(): uint32 { let a: uint32[][] = [[1], []]; a[1].push(2); a.push([3, 4]); const first = a.remove(0); return first.len() * 100 + a.len() * 10 + a[1][1]; }
const n: uint32 = comptime(made());
export function run(): void { const a: int32[n] = []; }