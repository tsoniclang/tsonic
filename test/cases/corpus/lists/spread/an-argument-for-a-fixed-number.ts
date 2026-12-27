function f<N extends comptime<uint32>>(a: int32[N]): uint32 { return N; }
export function run(a: int32[2]): uint32 { return f([...a]); }