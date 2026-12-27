const size: uint32 = 4;
class Dim<N extends comptime<uint32>> { n: uint32; constructor(n: uint32) { this.n = n; } size(): uint32 { return N; } }
export function run(): uint32 { const z = (x: Dim<size>): uint32 => x.size() + x.n; return z(new Dim<4>(3)); }