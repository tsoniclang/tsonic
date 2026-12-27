class Tx { n: int32; constructor() { this.n = 0; } @finish end(this: owned<Tx>): void {} }
class S { n: int32; constructor(n: int32) { this.n = n; } }
class P { s: S; constructor() { this.s = new S(1); } @drop end(this: mut<P>): void {} }
function take(s: owned<S>): void {}
export function run(n: int32, d: int32): int32 { let p = new P(); const t = new Tx(); take(move(p.s)); const h: int32 = n / d; p.s = new S(2); move(t).end(); return h; }