async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { const t = pau(); await move(t); await move(t); return 1; }
export function main(): void {}