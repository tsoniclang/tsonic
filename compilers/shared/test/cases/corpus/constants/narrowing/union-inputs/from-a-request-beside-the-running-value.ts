function p(n: uint32): uint32 { return n; }
function un(x: uint32 | null): uint32 { return x ?? 7; }
export function run(): uint32 { const x: uint32 | null = comptime(p(1)); return comptime(un(x)) * 10 + un(x); }