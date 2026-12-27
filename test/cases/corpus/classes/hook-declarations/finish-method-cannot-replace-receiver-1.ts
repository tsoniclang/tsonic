class Tx { n: int32; constructor() { this.n = 0; } @finish end(this: owned<Tx>): void { reset(this); } }
function reset(t: mut<Tx>): void { t.n = 1; }
export function main(): void {}