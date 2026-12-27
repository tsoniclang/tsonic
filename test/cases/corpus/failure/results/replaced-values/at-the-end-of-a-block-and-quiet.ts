class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
function f<T extends Copyable>(b: owned<T>): void { const tx = new Tx(); { const c = move(b); } move(tx).end(); }
export function run(): int32 { f<int32>(1); return 1; }