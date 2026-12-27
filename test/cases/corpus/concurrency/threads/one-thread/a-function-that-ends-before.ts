async function pause(): Task<int32> { return 1; }
async function later(f: owned<() => int32>): Task<int32> { { const g = move(f); g(); } return await pause(); }
export function run(n: int32): Task<int32> { return later((): int32 => n); }