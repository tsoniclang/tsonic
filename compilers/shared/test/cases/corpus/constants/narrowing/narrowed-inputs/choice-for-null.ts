function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const x: uint32 | null = null; return comptime(x === null ? 1 : p(x)); }