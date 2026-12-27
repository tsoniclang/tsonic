class Tx { n: int32; constructor() { this.n = 1; } @finish close(this: owned<Tx>): void {} }
function stop(): never { while (true) {} }
function put(x: mut<Tx | null>, n: int32): void { if (x === null) x = new Tx(); }
export function run(): int32 { let x: Tx | null = null; put(x, x === null ? 0 : stop()); if (x === null) return 0; const n = x.n; move(x).close(); return n; }