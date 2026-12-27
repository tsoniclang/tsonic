async function twice(n: owned<int32>): Task<int32> { return n * 2; }
export async function main(): Task<void> { const n = await twice(21); if (n !== 42) throw new Error("wrong"); }