async function tick(): Task<void> {}
function read(xs: string[]): void {}
export async function run(p: owned<string[]>, n: owned<int32>): Task<int32> { await tick(); read(p); return n; }