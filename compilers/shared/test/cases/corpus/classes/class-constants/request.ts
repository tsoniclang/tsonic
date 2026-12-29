class P { static readonly size: uint32 = 4; }
export function run(): uint32 { return comptime(P.size * 2); }