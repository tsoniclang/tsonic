class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
function f(fn: owned<() => void>): void { const tx = new Tx(); move(tx).end(); fn = () => {}; }
export function run(): int32 { f(() => {}); return 1; }