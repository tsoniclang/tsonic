class Box { n: int32; constructor(n: int32) { this.n = n; } }
export function run(p: { a: Box | null }): int32 { const { a = new Box(1) } = p; return a.n; }