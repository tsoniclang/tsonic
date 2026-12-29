async function pause(): Task<int32> { return 1; }
function* items(f: owned<() => int32>): Sequence<int32> { yield f(); }
async function later(all: owned<Sequence<int32>>): Task<int32> { return await pause(); }
export function run(n: int32): Task<int32> { return later(items((): int32 => n)); }