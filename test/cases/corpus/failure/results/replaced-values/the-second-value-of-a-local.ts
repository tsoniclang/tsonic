class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
async function none(): Task<void> {}
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
class Bad { n: int32; constructor() { this.n = 3; } @drop end(this: mut<Bad>): void { const t = start(); } }
function f<T extends Copyable>(b: owned<T>): T { const tx = new Tx(); let a: T = copy(b); a = move(b); move(tx).end(); return move(a); }
export function run(): int32 { const s = f<Shared<Bad>>(new Shared<Bad>(new Bad())); return 0; }