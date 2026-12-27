async function pau(): Task<int32> { return 1; }
function see(n: int32): int32 { return n; }
async function f(): Task<int32> { try { see(1); } finally { await pau(); } return 1; }
export function main(): void {}