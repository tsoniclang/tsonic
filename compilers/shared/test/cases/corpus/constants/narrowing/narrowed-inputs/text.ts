function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const y: uint32 | string = "a"; if (is<uint32>(y)) { return comptime(p(y)); } return 1; }