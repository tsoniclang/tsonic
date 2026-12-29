function fit<N extends comptime<uint32>>(a: int32[N], b: int32[N]): uint32 { return N; }
function run<N extends comptime<uint32>>(): uint32 {
    const left = N * 2;
    const right = N * 2;
    const a = new int32[left]();
    const b = new int32[right]();
    return fit(a, b);
}