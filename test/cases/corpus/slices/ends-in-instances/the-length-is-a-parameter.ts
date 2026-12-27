function f<N extends comptime<uint32>>(x: int32[N]): uint32 { return x.slice(3).count; }
export function run(): uint32 { return f([1, 2]); }