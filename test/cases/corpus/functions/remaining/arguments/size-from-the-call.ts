function size<N extends comptime<uint32>>(...v: int32[N]): uint32 { return N; }
export function run(): uint32 { return size(4, 5, 6) * 10 + size(); }