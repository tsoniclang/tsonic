async function pause(): Task<void> {}
function eat(l: owned<int32[]>): void {}
export async function run(l: owned<int32[]>): Task<void> { for (const n of l) { await pause(); eat(move(l)); break; } }