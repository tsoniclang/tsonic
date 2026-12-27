class Tx { n: int32; constructor() { this.n = 1; } @finish end(this: owned<Tx>): void { } }
class H { w: Tx | null; constructor() { this.w = null; } @finish close(this: owned<H>): void { const x = move(this.w); if (x !== null) { move(x).end(); } }
fill(this: mut<H>): void { if (this.w === null) { this.w = new Tx(); } } }
export function run(): int32 { let h = new H(); h.fill(); h.fill(); const n = h.w === null ? 0 : 1; move(h).close(); return n; }