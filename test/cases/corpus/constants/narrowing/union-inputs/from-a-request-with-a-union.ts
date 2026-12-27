function un(x: uint32 | null): uint32 { return x ?? 7; }
function same(x: uint32 | null): uint32 | null { return x; }
export function run(): uint32 { const x: uint32 | null = 3; const y: uint32 | null = comptime(same(x)); return comptime(un(y)); }