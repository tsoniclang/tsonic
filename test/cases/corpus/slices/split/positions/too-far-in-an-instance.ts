function size<N extends comptime<uint32>>(xs: int32[N]): uint32 { const [low, high] = xs.split(3); return low.count + high.count; }
export function run(): uint32 { return size<4>([1, 2, 3, 4]); }
export function other(): uint32 { return size<2>([1, 2]); }