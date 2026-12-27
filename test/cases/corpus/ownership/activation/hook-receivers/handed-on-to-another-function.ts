class H { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<H>): void { swap(new W(this)); } }
class W { x: mut<H>; constructor(x: mut<H>) { this.x = x; } }
function swap(w: owned<W>): void { other(w.x); }
function other(h: mut<H>): void { h = new H(3); }
export function run(): void { let h = new H(1); }