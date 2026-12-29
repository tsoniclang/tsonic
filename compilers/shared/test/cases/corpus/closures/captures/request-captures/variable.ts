function p(n: uint32): uint32 { return n; }
export function run(): uint32 { let n: uint32 = 2; const f = (): uint32 => comptime(p(n)); n = 3; return f(); }