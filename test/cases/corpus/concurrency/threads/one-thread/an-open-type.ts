async function pause(): Task<int32> { return 1; }
export async function run<T extends Clone>(value: owned<T>): Task<T> { await pause(); return move(value); }