function size(): uint32 { return 31; }
function f(x: int32): int32 { const a: uint32 = comptime(size()); const h: (v: int32) => int32 = v => false ? v << a : 1; return h(x); }
export function run(): int32 { return f(1); }