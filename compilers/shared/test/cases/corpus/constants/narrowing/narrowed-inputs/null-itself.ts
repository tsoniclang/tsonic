function un(x: uint32 | null): uint32 { return x ?? 7; }
export function run(): uint32 { const x: uint32 | null = null; if (x === null) { return comptime(un(x)); } return 1; }