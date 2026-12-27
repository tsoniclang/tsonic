class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
interface Named { name(): int32; }
class W<T> implements Named { t: T; constructor(t: owned<T>) { this.t = move(t); } name(): int32 { return 1; } }
function f<T>(t: owned<W<T>>): Named { return move(t); }
export function g(own: owned<W<Tx>>): Named { return f<Tx>(move(own)); }