async function pause(): Task<int32> { return 1; }
export async function run(): Task<int32> { const p = { a: await pause(), b: await pause() }; return p.a + p.b + await pause(); }