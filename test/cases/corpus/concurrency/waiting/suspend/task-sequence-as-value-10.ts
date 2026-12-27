async function pau(): Task<int32> { return 1; }
function see(n: int32): int32 { return n; }
@reference class O2 { v: int32 | null; constructor() { this.v = 1; } }
async function f(): Task<int32> { let o = new O2(); if (o.v !== null) { await pau(); return see(o.v); } return 1; }
export function main(): void {}