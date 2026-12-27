interface Sized { size(): int32; }
class Box implements Sized { n: int32; constructor(n: int32) { this.n = n; } size(): int32 { return this.n; } }
function take(x: owned<Sized>): int32 { return x.size(); }
export function run(): int32 { return take(comptime(new Box(3))) + take(comptime(new Box(4))); }