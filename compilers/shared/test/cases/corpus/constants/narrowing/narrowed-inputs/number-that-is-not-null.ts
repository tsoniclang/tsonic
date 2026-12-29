function un(x: uint32 | null): uint32 { return x ?? 7; }
export function run(): uint32 { const y: uint32 | null = 3; if (y === null) { return comptime(un(y)); } return 1; }