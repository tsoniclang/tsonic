class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
class A { constructor() { throw new Error("a"); } }
class B { constructor() {} @drop end(this: mut<B>): void { } }
export function run(): int32 { const tx = new Tx(); try { const a = new A(); } catch { } { const b = new B(); } move(tx).end(); return 1; }