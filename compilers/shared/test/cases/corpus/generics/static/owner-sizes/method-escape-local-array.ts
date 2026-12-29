class Ring<N extends comptime<uint32>> {
    static readonly size = N * 2;
    private make() {
        const n = N + 1;
        return new int32[n]();
    }
}