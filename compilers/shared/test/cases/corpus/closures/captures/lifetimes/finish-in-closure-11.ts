class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
export function f(t: owned<Tx>): void { let k = move((): void => { move(t).commit(); }); }