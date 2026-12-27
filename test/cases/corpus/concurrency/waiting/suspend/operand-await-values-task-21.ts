class K { @finish end(this: owned<K>): void {} }
async function f(): Task<K> { return new K(); }
async function g(): Task<int32> { const k = await f(); move(k).end(); return 1; }
export function main(): void {}