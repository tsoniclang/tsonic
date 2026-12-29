class K { @finish end(this: owned<K>): void {} }
async function wait(): Task<int32> { return 1; }
async function pau(): Task<int32> { try { return await wait(); } finally { throw new Error("closed"); } }
function f(): void { const k = new K(); { const t = pau(); } move(k).end(); }
export function main(): void {}