function size<T, N extends comptime<uint32>>(xs: T[N], ys: int32[N]): uint32 { return N; }
export function run(): uint32 { return size(["a", "b"], [1, 2]); }