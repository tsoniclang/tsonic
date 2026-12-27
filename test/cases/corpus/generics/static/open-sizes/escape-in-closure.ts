function make<N extends comptime<uint32>>() {
    const size = N * 2;
    return (): int32[size] => new int32[size]();
}