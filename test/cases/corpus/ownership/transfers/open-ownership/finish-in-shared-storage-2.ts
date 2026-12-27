class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
@reference class N { t: Tx; constructor(t: owned<Tx>) { this.t = move(t); } }
export function f(t: owned<Tx>): N { return new N(move(t)); }