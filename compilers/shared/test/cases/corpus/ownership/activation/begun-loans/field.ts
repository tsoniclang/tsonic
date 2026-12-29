class Tx { n: int32; constructor() { this.n = 1; } @finish close(this: owned<Tx>): void {} }
function stop(): never { while (true) {} }
function put(x: mut<Tx | null>, n: int32): void { if (x === null) x = new Tx(); }
class H { t: Tx | null; constructor() { this.t = null; } }
export function run(): void { let h = new H(); put(h.t, h.t === null ? 0 : stop()); }