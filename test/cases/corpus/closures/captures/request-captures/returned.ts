function p(n: uint32): uint32 { return n; }
function made(): () => uint32 { const n: uint32 = 2; return (): uint32 => comptime(p(n)); }
export function run(): uint32 { const f = made(); return f(); }