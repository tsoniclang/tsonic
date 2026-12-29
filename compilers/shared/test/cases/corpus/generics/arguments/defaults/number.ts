const SIZE: uint32 = 3;
class Buffer<N extends comptime<uint32> = SIZE> { constructor() {} size(): uint32 { return N; } }
class Two<N extends comptime<uint32> = 2, M extends comptime<uint32> = N> { constructor() {} size(): uint32 { return M; } }
export function run(): uint32 { const b: Buffer<3> = new Buffer(); const t: Two<5, 5> = new Two<5>(); const u: Two<2, 2> = new Two(); return b.size() * 100 + t.size() * 10 + u.size(); }