async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { try { return 1; } finally { await pau(); } }
export function main(): void {}