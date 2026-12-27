class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
function hold<T>(t: owned<T>): void { const k = move((): void => { const s: borrow<T> = t; }); }
export function f(own: owned<Tx>): void { hold<Tx>(move(own)); }