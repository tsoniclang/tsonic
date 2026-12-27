function dim<T extends comptime<uint32>>(): uint32 { return T; }
class M<N extends comptime<uint32>> {
    static readonly s = { h: { width: N * 2 } };
    make(): int32[M.s.h.width] { return new int32[M.s.h.width](); }
    width(): uint32 { return dim<M.s.h.width>(); }
}
export function run(): uint32 { const f = new M<3>(); return f.make().slice(0).count * 10 + f.width(); }