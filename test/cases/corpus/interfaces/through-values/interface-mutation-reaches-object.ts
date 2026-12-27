interface Shape { area(): int32; scaled(by: int32): int32; }
interface Counter { next(this: mut<this>): int32; }
interface Source<T> { read(): T; }
class Steps implements Counter { n: int32; constructor(n: int32) { this.n = n; } next(this: mut<Steps>): int32 { this.n += 1; return this.n; } }
class Twice implements Counter { n: int32; constructor(n: int32) { this.n = n; } next(this: mut<Twice>): int32 { this.n *= 2; return this.n; } }
class Hold { counter: Counter; constructor(counter: owned<Counter>) { this.counter = move(counter); } }
function advance(c: mut<Counter>): int32 { c.next(); return c.next(); }
export function local(n: int32): int32 { let c: Counter = new Steps(n); const first = advance(c); return first * 100 + c.next(); }
export function field(n: int32): int32 { let h = new Hold(new Twice(n)); advance(h.counter); return h.counter.next(); }
export function replaced(n: int32): int32 { let h = new Hold(new Twice(n)); h.counter.next(); h.counter = new Steps(n); return advance(h.counter); }