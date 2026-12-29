function un(x: uint32 | null): uint32 { return x ?? 7; }
export function run(): uint32 { const x: uint32 | null = 3; if (comptime(un(x)) === 3) { return 1; } }