async function pau(): Task<int32> { return 1; }
async function f<T extends Sendable>(x: owned<T>): Task<T> { await pau(); return move(x); }
export function main(): void {}