class Ring<N extends comptime<uint32>> {
    static readonly base = N;
    static readonly size = Ring.base * 2;
    echo(a: owned<int32[Ring.size]>): int32[Ring.size] {
        const n = N + 1;
        const scratch = new int32[n]();
        return move(a);
    }
}
export function run(): int32 { const pair: int32[2] = new Ring<1>().echo([3, 4]); return pair[0] + pair[1]; }