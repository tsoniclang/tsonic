class K { @finish end(this: owned<K>): void {} }
function* sq(): Sequence<int32> { yield 1; }
function f(): void { const k = new K(); { const t = sq(); } move(k).end(); }
export function main(): void {}