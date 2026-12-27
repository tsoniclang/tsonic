class Ring<N extends comptime<uint32>> {
    static readonly size: uint32 = N * 2;
    make(): () => int32[Ring.size] { const n = N+1; const scratch = new int32[n](); return (): int32[Ring.size] => new int32[Ring.size](); }
}
export function run(): uint32 { const r = new Ring<4>(); const f = r.make(); return f().slice(0).count; }