function f<N extends comptime<uint32>>(x: int32[4]): uint32 { const n: uint32 = N; return x.slice(0, n).count; }
export function run(): uint32 { return f<5>([1, 2, 3, 4]); }