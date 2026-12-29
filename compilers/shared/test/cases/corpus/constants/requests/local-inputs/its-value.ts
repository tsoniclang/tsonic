function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const m: uint32 = comptime(p(m)); return m; }