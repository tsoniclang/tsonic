class Box { n: int32; constructor(n: int32) { this.n = n; } }
class Two { a: Box; b: Box; constructor() { this.a = new Box(1); this.b = new Box(2); } }
class Holder { two: Two; count: int32; constructor() { this.two = new Two(); this.count = 0; } get(this: mut<Holder>): borrow<Two, this> { this.count += 1; return this.two; } }
export function run(): int32 { let h = new Holder(); const { a, b } = h.get(); const sum = a.n * 10 + b.n; return h.count * 100 + sum; }