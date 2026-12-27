async function pause(): Task<int32> { return 1; }
export async function run(): Task<int32> { const f = (): int32 => await pause(); return f(); }