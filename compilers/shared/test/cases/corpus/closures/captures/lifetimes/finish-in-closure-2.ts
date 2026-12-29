class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
class W<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }
export function f(t: owned<W<Tx>>): void { const k = move((): void => { const s: borrow<W<Tx>> = t; }); }