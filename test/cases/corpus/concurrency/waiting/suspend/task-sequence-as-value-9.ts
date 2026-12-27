async function pau(): Task<int32> { return 1; }
function see(n: int32): int32 { return n; }
async function f(): Task<int32> { let v: int32 | null = 1; await pau(); if (v !== null) { await pau(); return see(v); } return 1; }
export function main(): void {}