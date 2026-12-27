class K { @finish end(this: owned<K>): void {} }
function* sq(): Sequence<int32> { try { yield 1; } finally { throw new Error("closed"); } }
function f(): void { const k = new K(); { const t = sq(); } move(k).end(); }
export function main(): void {}