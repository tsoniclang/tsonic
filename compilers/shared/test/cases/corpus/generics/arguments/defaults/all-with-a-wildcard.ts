class P<K, V = K> { k: K; constructor(k: owned<K>) { this.k = move(k); } }
function ask(x: P<int32> | string): int32 { return is<P<_, _>>(x) ? 1 : 0; }
export function run(): int32 { return ask(new P<int32>(4)) * 10 + ask("a"); }