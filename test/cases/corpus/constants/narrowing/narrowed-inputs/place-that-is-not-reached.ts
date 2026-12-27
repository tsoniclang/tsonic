function p(n: uint32): uint32 { return 1 / n; }
export function run(): uint32 { if (false) { return comptime(p(0)); } return 1; }