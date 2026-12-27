function see(n: int32): void {}
class R { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<R>): void { } }
function eat(r: owned<R>): void { }
function f(): void { let r = new R(1); let k = move((): void => { eat(move(r)); see(1); r = new R(2); }); k(); }
export function main(): void {}