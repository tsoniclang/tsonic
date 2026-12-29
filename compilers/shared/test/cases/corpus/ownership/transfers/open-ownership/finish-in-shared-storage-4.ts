class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
@reference class M<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }
function f<T>(t: owned<T>): M<T> { return new M<T>(move(t)); }
export function g(own: owned<Tx>): void { const m = f<Tx>(move(own)); }