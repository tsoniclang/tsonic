interface S { area(): int32; }
class K implements S { area(): int32 { return 1; } @finish done(this: owned<K>): void {} }
function mk<T>(): S { return new K(); }
export function f(): S { return mk<int32>(); }