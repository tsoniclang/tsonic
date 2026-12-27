class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void {} }
function* s(): Sequence<int32> { try { yield 1; } finally { throw new Error("x"); } }
export function run(): void { let q = s(); const t = new Tx(1); { const a = s(); } q = s(); move(t).commit(); }