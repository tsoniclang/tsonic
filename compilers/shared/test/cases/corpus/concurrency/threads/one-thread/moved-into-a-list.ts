async function pause(): Task<int32> { return 1; }
async function later(f: owned<() => int32>): Task<int32> { const all: (() => int32)[] = [move(f)]; let sum = await pause(); for (const g of all) sum += g(); return sum; }
export function run(n: int32): Task<int32> { return later((): int32 => n); }