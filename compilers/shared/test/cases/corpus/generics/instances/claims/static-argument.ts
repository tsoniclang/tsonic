interface Sized<N extends comptime<uint32>> { fill(): int32[N]; }
class Three implements Sized<3> { constructor() {} fill(): int32[3] { return new int32[3](); } }
function size<N extends comptime<uint32>>(s: Sized<N>): uint32 { return N; }
export function run(): uint32 { return size(new Three()); }