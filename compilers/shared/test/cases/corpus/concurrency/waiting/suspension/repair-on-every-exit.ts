class P { n: int32; constructor() { this.n = 1; } }
async function step(): Task<int32> { return 3; }
export async function f(): Task<int32> { let p = new P(); const n = move(p.n); try { await step(); } finally { p.n = n; } return p.n; }