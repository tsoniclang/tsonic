interface Named { name(): int32; }
class W<T> implements Named { t: T; constructor(t: owned<T>) { this.t = move(t); } name(): int32 { return 1; } }
function f<T>(t: owned<W<T>>): Named { return move(t); }
export function g(n: int32): int32 { return f(new W<int32>(n)).name(); }