class Q { readonly x: int32; constructor(n: int32) { this.x = n; return; this.x = 2; } }
export function run(n: int32): int32 { const q = new Q(n); return q.x; }