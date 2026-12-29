function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const x: uint32 | null = comptime(p(3)); if (x !== null) { return comptime(p(x)); } return 1; }