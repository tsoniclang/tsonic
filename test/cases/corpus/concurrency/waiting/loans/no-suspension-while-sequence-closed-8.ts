class K { @finish end(this: owned<K>): void {} }
async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { const k = new K(); move(k).end(); await pau(); return 1; }
export function main(): void {}