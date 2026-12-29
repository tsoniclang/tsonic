class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
class H { slot: Tx | null; constructor() { this.slot = null; } @finish close(this: owned<H>): void { const x = move(this.slot); if (x !== null) move(x).end(); } }
function put(h: mut<H>): void { if (h.slot !== null) return; h.slot = null; h.slot = new Tx(); }
export function run(): int32 { let h = new H(); put(h); const n = h.slot === null ? 0 : 1; move(h).close(); return n; }