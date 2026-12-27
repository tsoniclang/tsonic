interface Named { name(): int32; }
class W<T> implements Named { t: T; constructor(t: owned<T>) { this.t = move(t); } name(): int32 { return 1; } }
export function f<T>(t: owned<W<T>>): Named { return move(t); }