class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
export function f(fn: owned<() => void>): void { const tx = new Tx(); fn = () => {}; move(tx).end(); }