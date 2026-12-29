async function f<T>(x: owned<T>): Task<T> { return move(x); }
export function main(): void {}