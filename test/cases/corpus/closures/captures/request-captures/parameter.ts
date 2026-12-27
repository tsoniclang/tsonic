function p(n: uint32): uint32 { return n; }
export function run(n: uint32): uint32 { const f = (): uint32 => comptime(p(n)); return f(); }