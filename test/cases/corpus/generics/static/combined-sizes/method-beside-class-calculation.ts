class Ring<N extends comptime<uint32>> {
    static readonly size: uint32 = N * 2;
    width<K extends comptime<uint32>>(): uint32 {
        const total = K + N;
        const tmp: int32[total] = new int32[total]();
        const row = new int32[Ring.size]();
        return tmp.slice(0).count * 10 + row.slice(0).count;
    }
}
export function run(): uint32 { return new Ring<3>().width<0>(); }