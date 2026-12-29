async function pause(): Task<void> {}
export async function run(items: owned<int32[]>): Task<void> { for (const item of items) await pause(); }