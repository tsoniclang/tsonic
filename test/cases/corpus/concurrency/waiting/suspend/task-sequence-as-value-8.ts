async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { const n = await pau() + await pau(); return n; }
export function main(): void {}