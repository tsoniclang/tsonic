async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { try { await pau(); } finally { try { await pau(); } finally { await pau(); } } return 1; }
export function main(): void {}