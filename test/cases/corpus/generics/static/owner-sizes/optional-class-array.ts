class Ring<N extends comptime<uint32>> {
    static readonly size: uint32 = N * 2;
    get(flag: boolean): int32[Ring.size] | null { const n = N+1; const scratch = new int32[n](); return flag ? new int32[Ring.size]() : null; }
}
export function run(): uint32 { const x = new Ring<3>().get(true); return x === null ? 0 : x.slice(0).count; }