class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
class Holder {
    tx: Tx | null;
    n: int32;
    constructor(c: boolean) { this.n = 0; this.tx = c ? new Tx() : null; }
    @finish end(this: owned<Holder>): void { if (this.tx !== null) move(this.tx).end(); }
}
function touch(n: mut<int32>): boolean { n = 1; return true; }
export function run(c: boolean): void {
    let n: int32 = 0;
    let o = new Holder(c);
    if (o.tx === null && touch(n)) o.tx = new Tx();
    move(o).end();
}