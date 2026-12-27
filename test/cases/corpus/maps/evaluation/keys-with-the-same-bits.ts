function made(): uint32 { let a = new Set<int64>(); a.add(-1); a.add(4294967295); a.add(4294967295); let b = new Set<uint64>(); b.add(1); b.add(4294967297); return a.count * 10 + b.count; }
const n: uint32 = comptime(made());
export function run(): void { const a: int32[n] = []; }