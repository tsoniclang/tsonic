async function pau(): Task<int32> { return 1; }
function see(n: int32): int32 { return n; }
async function f(): Task<int32> { const k = see; await pau(); return k(1); }
export function main(): void {}