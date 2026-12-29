function un(x: uint32 | null): uint32 { return x ?? 7; }
export function run(k: uint32): uint32 { const x: uint32 | null = k; return comptime(un(x)); }