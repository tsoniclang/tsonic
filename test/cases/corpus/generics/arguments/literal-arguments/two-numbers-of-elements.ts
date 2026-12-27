function size<T, N extends comptime<uint32>>(xs: T[N], ys: T[N]): uint32 { return N; }
export function run(): uint32 { return size([1, 2], [1]); }