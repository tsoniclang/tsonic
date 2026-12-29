function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const x: uint32 | null = null; if (x !== null) { return comptime(true ? 1 : p(x)); } return 2; }