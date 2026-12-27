interface Sized { size(): int32; }
class Box implements Sized { n: int32; constructor(n: int32) { this.n = n; } size(): int32 { return this.n; } }
function made(): Sized { return comptime(new Box(3)); }
export function run(): int32 { const x = made(); return x.size(); }