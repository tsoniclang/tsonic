async function none(): Task<void> {}
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
class Bad { n: int32; constructor() { this.n = 1; } @drop end(this: mut<Bad>): void { const t = start(); } }
type U = Tx | Bad | null;
function r(): U { try { const t = start(); return new Bad(); } catch { return null; } }
function q(): void { const u = r(); if (is<Tx>(u)) { move(u).end(); } }
export function run(): int32 { const tx = new Tx(); q(); move(tx).end(); return 1; }