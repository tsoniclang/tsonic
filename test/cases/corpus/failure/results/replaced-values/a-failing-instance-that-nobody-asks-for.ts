class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
async function none(): Task<void> {}
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
class Bad { n: int32; constructor() { this.n = 3; } @drop end(this: mut<Bad>): void { const t = start(); } }
function f<T extends Copyable>(a: owned<T>, b: owned<T>): void { const tx = new Tx(); a = move(b); move(tx).end(); }
function unused(): Shared<Bad> { return new Shared<Bad>(new Bad()); }
export function run(): int32 { f<boolean>(true, false); return 1; }