class Box { n: int32; constructor(n: int32) { this.n = n; } }
class Two { a: Box; b: Box; constructor() { this.a = new Box(1); this.b = new Box(2); } }
function f(t: mut<Two>): int32 { const { a } = t; t.b = new Box(4); return a.n * 10 + t.b.n; }
export function run(): int32 { let t = new Two(); return f(t); }