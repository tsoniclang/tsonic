async function pau(): Task<int32> { return 1; }
function see(n: int32[]): int32 { return n[0]; }
async function f(q: boolean, x: int32[]): Task<int32> { if (q) { await pau(); } return see(x); }
export function main(): void {}