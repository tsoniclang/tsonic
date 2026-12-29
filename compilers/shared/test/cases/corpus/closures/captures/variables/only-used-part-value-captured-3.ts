function see(n: int32): void {}
class R { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<R>): void { } }
class HH { r: R; n: int32; constructor(r: owned<R>) { this.r = move(r); this.n = 1; } }
function f(h: mut<HH>): void { let k = (): void => { h.r = new R(2); }; see(h.n); k(); }
export function main(): void {}