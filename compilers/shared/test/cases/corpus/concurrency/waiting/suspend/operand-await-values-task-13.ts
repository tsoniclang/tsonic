async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { const t = pau(); const a = await move(t); return a; }
export function main(): void {}