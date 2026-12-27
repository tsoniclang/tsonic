class Box { n: int32; constructor(n: int32) { this.n = n; } }
class Two { a: Box; b: Box; constructor(n: int32) { this.a = new Box(n); this.b = new Box(2); } }
export function run(c: boolean): int32 { const s = new Two(3); const t = new Two(4); const { a, b } = c ? s : t; return a.n * 10 + b.n; }