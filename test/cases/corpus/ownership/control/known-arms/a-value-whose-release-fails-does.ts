async function none(): Task<void> {}
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
class Bad { n: int32; constructor() { this.n = 1; } @drop end(this: mut<Bad>): void { const t = start(); } }
type U = Tx | Bad | null;
function q(): void { let x: U = new Bad(); }
export function run(): int32 { const tx = new Tx(); q(); move(tx).end(); return 1; }