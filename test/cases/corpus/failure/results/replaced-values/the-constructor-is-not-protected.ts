class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
class A { constructor() { throw new Error("a"); } }
export function run(): int32 { const tx = new Tx(); const a = new A(); move(tx).end(); return 1; }