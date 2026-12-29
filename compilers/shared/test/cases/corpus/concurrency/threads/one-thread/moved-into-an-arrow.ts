async function pause(): Task<int32> { return 1; }
async function later(f: owned<() => int32>): Task<int32> { const g = move((): int32 => f()); const n = await pause(); return g() + n; }
export function run(n: int32): Task<int32> { return later((): int32 => n); }