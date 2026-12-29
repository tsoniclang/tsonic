class H { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<H>): void { let w = new W(this); set(w); } }
class W { x: mut<H>; constructor(x: mut<H>) { this.x = x; } }
function set(w: mut<W>): void { w.x.n = 2; }
export function run(): void { let h = new H(1); }