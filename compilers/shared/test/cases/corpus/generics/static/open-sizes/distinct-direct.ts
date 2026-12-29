function fit<N extends comptime<uint32>>(a: int32[N], b: int32[N]): uint32 { return N; }
function run<N extends comptime<uint32>>(): uint32 {
    const a = new int32[N * 2]();
    const b = new int32[N * 2]();
    return fit(a, b);
}