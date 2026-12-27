class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
function f<T extends Copyable>(a: owned<T>, b: owned<T>): void { const tx = new Tx(); a = move(b); move(tx).end(); }
export function run(): int32 { f<int32>(1, 2); return 1; }