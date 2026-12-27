function p(n: uint32): uint32 { return n; }
export function run(k: uint32): uint32 { const x: uint32 | null = k; if (x !== null) { return comptime(p(x)); } return 1; }