function f<N extends comptime<uint32>>(x: int32[4]): uint32 { if (x[0] === 1) return 7; return x.slice(N).count; }
export function run(): uint32 { return f<5>([1, 2, 3, 4]); }