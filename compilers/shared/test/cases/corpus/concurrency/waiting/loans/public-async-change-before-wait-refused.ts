async function pause(): Task<void> {}
export async function set(x: mut<int32>): Task<void> { await pause(); x = 31; }