function made(): uint32 { let a: uint32[][] = [[1], []]; a[1].add(2); a.add([3, 4]); const first = a.remove(0); return first.count * 100 + a.count * 10 + a[1][1]; }
const n: uint32 = comptime(made());
export function run(): void { const a: int32[n] = []; }