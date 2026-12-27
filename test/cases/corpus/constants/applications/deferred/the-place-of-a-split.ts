function f<N extends comptime<uint32>>(x: int32[4]): uint32 {
    const [l, r] = x.split(comptime(N));
    return l.count;
}
export const j = f<5>([1, 2, 3, 4]);