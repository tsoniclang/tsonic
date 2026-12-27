function p(n: uint32): uint32 { return n; }
function un(x: uint32 | null): uint32 { return x ?? 7; }
const g: uint32 = p(4);
export function run(): uint32 { const x: uint32 | null = g; return comptime(un(x)); }