async function pause(): Task<void> {}
export async function run(l: owned<int32[]>): Task<void> { const f = move(async (): Task<void> => { for (const n of l) await pause(); }); await f(); }