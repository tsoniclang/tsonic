function f<N extends comptime<uint32>>(x: int32[4]): uint32 { return x.slice(0, N).count; }
export function run(): uint32 { return f<4>([1, 2, 3, 4]); }