async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { const n = await pau(), m = 2; return n + m; }
export function main(): void {}