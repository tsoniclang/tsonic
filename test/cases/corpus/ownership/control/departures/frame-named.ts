class P { n: int32; constructor(n: int32) { this.n = n; } }
async function step(): Task<int32> { return 1; }
function use(p: P, k: int32): int32 { return p.n + k; }
export async function run(): Task<int32> { const p = new P(1); return use(p, await step()); }