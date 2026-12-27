async function pau(): Task<int32> { return 1; }
function pickm(a: mut<int32>, b: mut<int32>, c: boolean): mut<int32, a | b> { return c ? a : b; }
async function f(): Task<int32> { let n = 1; let r: mut<int32> = pickm(n, n, true); await pau(); return 1; }
export function main(): void {}