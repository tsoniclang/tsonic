class R { n: int32; constructor(n: int32) { this.n = n; } @drop free(this: mut<R>): void { this.n = 0; } }
class H { r: borrow<R>; constructor(r: R) { this.r = r; } @drop end(this: mut<H>): void { note(this.r.n); } }
function note(n: int32): void {}
export function run(): void { let g: H; let r = new R(1); g = new H(r); }