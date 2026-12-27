class K { @finish end(this: owned<K>): void {} }
async function f(): Task<K> { return new K(); }
function g(): void { f(); }
export function main(): void {}