function eat(n: owned<uint32>): uint32 { return n; }
export function run(): uint32 { const n: uint32 = 2; return comptime(eat(move(n))); }