function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const f = (): uint32 => comptime(p(n)); const n: uint32 = 2; return f(); }