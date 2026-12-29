class K { @finish end(this: owned<K>): void {} }
async function pau(): Task<int32> { return 1; }
function f(): void { const k = new K(); { const t = pau(); const g = move((): int32 => { t; return 1; }); } move(k).end(); }
export function main(): void {}