interface Sized { size(): int32; }
class Box implements Sized { n: int32; constructor(n: int32) { this.n = n; } size(): int32 { return this.n; } }
function read(x: Sized): int32 { return x.size(); }
function size<N extends comptime<int32>>(): int32 { return read(comptime(new Box(N))); }
export function run(): int32 { return size<3>() + size<4>(); }