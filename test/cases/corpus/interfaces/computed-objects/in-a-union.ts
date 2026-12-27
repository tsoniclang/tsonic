interface Sized { size(): int32; }
class Box implements Sized { n: int32; constructor(n: int32) { this.n = n; } size(): int32 { return this.n; } }
function read(x: Sized | null): int32 { return x === null ? 0 : x.size(); }
export function run(): int32 { return read(comptime(new Box(3))); }