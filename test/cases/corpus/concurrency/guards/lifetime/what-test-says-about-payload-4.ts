@reference class Q { v: int32 | null; constructor() { this.v = null; } }
function f(q: mut<Q>): int32 { if (q.v !== null) { return q.v; } return 1; }
export function main(): void {}