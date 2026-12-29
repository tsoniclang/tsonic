function* s(): Sequence<int32> { try { yield 1; } finally { throw new Error("x"); } }
class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
function g(): void { const q = s(); }
export function f(): void { const t = new Tx(1); g(); move(t).commit(); }