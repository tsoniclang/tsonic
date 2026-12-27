function un(x: uint32 | null): uint32 { return x ?? 7; }
export function run(): uint32 { const b: boolean = false; const x: uint32 | null = b ? 3 : null; return comptime(un(x)); }