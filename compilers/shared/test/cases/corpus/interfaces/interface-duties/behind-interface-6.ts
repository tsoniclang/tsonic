interface S { area(): int32; }
function hide<T extends S>(t: owned<T>): S { return move(t); }
class K<U> implements S { area(): int32 { return 1; } @finish done(this: owned<K<U>>): void {} }
export function f(): S { return hide(new K<int32>()); }