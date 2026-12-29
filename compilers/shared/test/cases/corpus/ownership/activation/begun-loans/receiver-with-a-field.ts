class Tx { n: int32; constructor() { this.n = 1; } @finish close(this: owned<Tx>): void {} }
function stop(): never { while (true) {} }
class H { t: Tx | null; constructor() { this.t = null; } fill(this: mut<H>, n: int32): void { if (this.t === null) this.t = new Tx(); } }
export function run(): void { let h = new H(); h.fill(h.t === null ? 0 : stop()); }