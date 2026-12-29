class Box { n: int32; constructor(n: int32) { this.n = n; } }
class Two { a: Box; b: Box; constructor() { this.a = new Box(1); this.b = new Box(2); } }
export function run(t: mut<Two>): int32 { const { a, b } = t; t.a = new Box(4); return a.n; }