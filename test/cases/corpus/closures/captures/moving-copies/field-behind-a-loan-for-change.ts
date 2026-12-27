class Q { x: int32; constructor(x: int32) { this.x = x; } }
export function f(q: mut<Q>): int32 { let g = move((): int32 => { q.x += 1; return q.x; }); return g(); }