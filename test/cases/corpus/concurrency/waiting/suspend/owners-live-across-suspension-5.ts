async function pau(): Task<int32> { return 1; }
async function f(k: owned<() => int32>): Task<int32> { k(); return await pau(); }
export function main(): void {}