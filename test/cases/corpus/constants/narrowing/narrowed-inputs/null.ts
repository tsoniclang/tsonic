function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const y: uint32 | null = null; if (y !== null) { return comptime(p(y)); } return 1; }