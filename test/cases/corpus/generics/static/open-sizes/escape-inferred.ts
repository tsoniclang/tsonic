function make<N extends comptime<uint32>>() {
    const size = N * 2;
    return new int32[size]();
}