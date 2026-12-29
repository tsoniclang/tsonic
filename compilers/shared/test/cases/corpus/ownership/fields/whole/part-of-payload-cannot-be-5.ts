class Tag { n: int32; constructor(n: int32) { this.n = n; } }
class Both { a: Tag; b: Tag; constructor(a: int32, b: int32) { this.a = new Tag(a); this.b = new Tag(b); } }
function make(some: boolean): Both | null { return some ? new Both(1, 2) : null; }
export function f(some: boolean): int32 { const x = make(some); if (x === null) return 0; let both: Both = move(x); const a = move(both.a); both.a = new Tag(a.n + 4); return both.a.n * 10 + both.b.n; }