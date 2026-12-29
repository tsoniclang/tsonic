class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
@reference class M<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }
class W<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }
export function f(t: owned<W<Tx>>): M<W<Tx>> { return new M<W<Tx>>(move(t)); }