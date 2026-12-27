function p(n: uint32): uint32 { return n; }
export function run(k: uint32): uint32 { const n: uint32 = k; const f = (): uint32 => comptime(p(n)); return f(); }