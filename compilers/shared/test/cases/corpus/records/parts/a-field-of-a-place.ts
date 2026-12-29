class Box { n: int32; constructor(n: int32) { this.n = n; } }
class Two { a: Box; b: Box; constructor() { this.a = new Box(1); this.b = new Box(2); } }
export function run(): int32 { const t = new Two(); const { a: { n }, b: { n: m } } = t; return n * 10 + m; }