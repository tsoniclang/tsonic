interface Width<W extends comptime<uint32>> { make(): int32[W]; }
class M<N extends comptime<uint32>> implements Width<M.s.h> {
    static readonly s = { h: N * 2 };
    make(): int32[M.s.h] { return new int32[M.s.h](); }
}
export function run(): uint32 { const w: Width<8> = new M<4>(); return w.make().slice(0).count; }