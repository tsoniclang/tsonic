async function pau(): Task<int32> { return 1; }
async function f(x: mut<int32>): Task<int32> { const n = x; await pau(); return n; }
export function main(): void {}