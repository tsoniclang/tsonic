function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const x: uint32 | null = 3; const y: uint32 | null = x; if (y !== null) { return comptime(p(y)); } return 1; }