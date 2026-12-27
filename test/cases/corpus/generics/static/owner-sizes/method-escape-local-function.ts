class Ring<N extends comptime<uint32>> {
    static readonly size = N * 2;
    private make() {
        const n = N + 1;
        return (): int32[n] => new int32[n]();
    }
}