class R { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<R>): void { } }
function eat(r: owned<R>): void { }
function f(b: boolean): void { let r = new R(1); let k = move((): void => { if (b) { eat(move(r)); } }); }
export function main(): void {}