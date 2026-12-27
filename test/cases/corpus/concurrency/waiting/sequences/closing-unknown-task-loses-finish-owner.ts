class K { @finish end(this: owned<K>): void {} }
function f(input: owned<Task<int32>>): void { const k = new K(); { const t = move(input); } move(k).end(); }
export function main(): void {}