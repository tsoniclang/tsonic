class H { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<H>): void { let w = new W(this); let v = new V(w); swap(v); } }
class W { x: mut<H>; constructor(x: mut<H>) { this.x = x; } }
class V { w: mut<W>; constructor(w: mut<W>) { this.w = w; } }
function swap(v: mut<V>): void { v.w.x = new H(2); }
export function run(): void { let h = new H(1); }