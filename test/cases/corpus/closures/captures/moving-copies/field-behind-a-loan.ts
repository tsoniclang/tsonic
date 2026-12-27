class Q { x: int32; constructor(x: int32) { this.x = x; } }
function f(q: Q): int32 { const g = move(() => q.x); return g() + q.x; }
export function run(): int32 { return f(new Q(3)); }