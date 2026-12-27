async function pau(): Task<int32> { return 1; }
async function f<T extends Sendable>(t: owned<T>): Task<T> { await pau(); return move(t); }
export function main(): void {}