class Box { n: int32; constructor(n: int32) { this.n = n; } }
class Two { a: Box; b: Box; constructor() { this.a = new Box(1); this.b = new Box(2); } }
export function run(): int32 { const { b } = new Two(); let c = move(b); c.n += 5; return c.n; }