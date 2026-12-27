function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const x: uint32 | null = 3; if (x === null) { return 1; } return comptime(p(x)); }