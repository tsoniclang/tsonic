async function pause(): Task<void> {}
export async function run(l: owned<int32[]>): Task<void> { for (const n of l) { await pause(); l.add(1); } }