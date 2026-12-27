class Tx { n: int32; constructor() { this.n = 0; } @finish end(this: owned<Tx>): void { reset(this); } }
function reset(t: mut<Tx>): void { again(t); }
function again(t: mut<Tx>): void { t = new Tx(); }
export function main(): void {}