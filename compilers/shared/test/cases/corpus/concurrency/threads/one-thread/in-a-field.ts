async function pause(): Task<int32> { return 1; }
class Holder { f: () => int32; constructor(f: owned<() => int32>) { this.f = move(f); } }
async function later(holder: owned<Holder>): Task<int32> { const n = await pause(); return holder.f() + n; }
export function run(n: int32): Task<int32> { return later(new Holder((): int32 => n)); }