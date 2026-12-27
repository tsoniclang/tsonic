class Ring<N extends comptime<uint32>> {
    static readonly size: uint32 = N * 2;
    see(a: int32[Ring.size]): borrow<int32[Ring.size], a> { const n = N+1; const scratch = new int32[n](); return a; }
}
export function run(): uint32 { const r = new Ring<2>(); const a: int32[4] = [1,2,3,4]; return r.see(a).slice(0).count; }