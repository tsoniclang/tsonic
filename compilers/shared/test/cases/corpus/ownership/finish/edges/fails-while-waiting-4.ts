class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
function g(b: boolean): void { let n: int32 = 1; try { n = 2; } catch (e) { n = 3; } if (b) throw new Error("x"); }
export function f(b: boolean): void { const t = new Tx(1); g(b); move(t).commit(); }