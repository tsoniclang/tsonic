class Tx { n: int32; constructor() { this.n = 1; } @finish close(this: owned<Tx>): void {} }
function stop(): never { while (true) {} }
function put(x: mut<Tx | null>, n: int32): void { if (x === null) x = new Tx(); }
function inner(): int32 { let x: Tx | null = null; put(x, x === null ? 0 : stop()); return 1; }
export const k: int32 = comptime(inner());
export function run(): int32 { return k; }