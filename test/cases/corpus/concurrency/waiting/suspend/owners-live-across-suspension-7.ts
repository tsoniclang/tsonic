async function pau(): Task<int32> { return 1; }
async function f<T>(x: owned<T>): Task<int32> { await pau(); return 1; }
export function main(): void {}