async function pause(): Task<int32> { return 1; }
async function later(all: owned<(() => int32)[]>): Task<int32> { let sum = await pause(); for (const f of all) sum += f(); return sum; }
export function run(n: int32): Task<int32> { return later([(): int32 => n]); }