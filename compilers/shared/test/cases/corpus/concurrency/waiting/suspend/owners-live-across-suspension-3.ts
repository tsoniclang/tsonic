async function pau(): Task<int32> { return 1; }
async function f(k: owned<() => int32>): Task<int32> { await pau(); return k(); }
export function main(): void {}