class Q { x: int32; constructor(x: int32) { this.x = x; } }
export function run(): int32 { let q = new Q(1); let f = move((): int32 => { q.x += 1; return q.x; }); return f() * 10 + q.x; }