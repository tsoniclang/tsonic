@reference class Q { v: int32 | null; constructor() { this.v = null; } }
function f(q: mut<Q>): int32 { q.v = 3; const n: int32 = q.v; return n; }
export function main(): void {}