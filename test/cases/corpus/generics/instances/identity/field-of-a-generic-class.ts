class K { n: int32; constructor(n: int32) { this.n = n; } }
class P { n: int32; constructor(n: int32) { this.n = n; } }
class Box<T> { w: T | K | P | null; constructor() { this.w = new P(1); } fill(this: mut<Box<T>>): void { if (!is<K | P>(this.w)) return; this.w = new K(4); } }
export function run(): int32 { let b = new Box<int32>(); b.fill(); const w: borrow<int32 | K | P | null> = b.w; return is<K>(w) ? w.n : 0; }