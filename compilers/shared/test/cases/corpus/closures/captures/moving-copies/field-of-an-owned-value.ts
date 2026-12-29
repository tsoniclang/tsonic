class Q { x: int32; constructor(x: int32) { this.x = x; } }
export function run(): int32 { let q = new Q(3); const f = move(() => q.x); q.x = 4; return f() * 10 + q.x; }