class K { @finish end(this: owned<K>): void {} }
function f(g: owned<() => int32>): void { const k = new K(); { const h = move(g); } move(k).end(); }
export function main(): void {}