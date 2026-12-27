class K { @finish end(this: owned<K>): void {} }
function* f(k: owned<K>): Sequence<int32> { move(k).end(); yield 1; }
export function main(): void {}