async function pause(): Task<int32> { return 1; }
export async function run(x: int32 | null): Task<int32> { switch (x) { case null: return await pause(); case is<int32>: return x + await pause(); } }