class Tx { n: int32; constructor() { this.n = 1; } @finish close(this: owned<Tx>): void {} }
function stop(): never { while (true) {} }
function made(b: boolean): Tx | null { return b ? new Tx() : null; }
export function run(b: boolean): void { let x: Tx | null = null; const old = replace(x, x === null ? made(b) : stop()); if (old !== null) move(old).close(); }