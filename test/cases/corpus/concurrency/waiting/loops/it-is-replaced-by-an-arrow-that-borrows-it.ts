async function pause(): Task<void> {}
export async function run(): Task<void> { let l: int32[] = [1]; for (const n of l) { const f = (): void => { l = [2]; }; f(); await pause(); } }