async function pause(): Task<void> {}
export async function run(): Task<void> { let l: int32[] = [1]; for (const n of l) { await pause(); l = [2]; } }