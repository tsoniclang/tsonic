class K { @finish end(this: owned<K>): void {} }
function* f(k: owned<K>): Sequence<int32> { yield 1; move(k).end(); }
export function main(): void {}