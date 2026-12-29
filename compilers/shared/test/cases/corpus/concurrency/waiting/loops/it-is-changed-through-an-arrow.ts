async function pause(): Task<void> {}
export async function run(): Task<void> { let l: int32[] = [1]; for (const n of l) { const f = (l: mut<int32[]>): void => { l = [2]; }; await pause(); f(l); } }