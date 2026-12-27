class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
class H { slot: Tx | null; constructor() { this.slot = null; } @finish close(this: owned<H>): void { const x = move(this.slot); if (x !== null) move(x).end(); } }
export function put(h: mut<H>): void { h.slot = new Tx(); }