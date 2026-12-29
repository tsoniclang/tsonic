class Tx { @finish end(this: owned<Tx>): void {} }
class H { tx: Tx; constructor(tx: owned<Tx>) { this.tx = move(tx); } }

export function put(hs: mut<H[]>): void { hs[0].tx = new Tx(); }