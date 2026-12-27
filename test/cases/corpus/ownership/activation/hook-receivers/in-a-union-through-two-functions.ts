class H { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<H>): void { let l: W | int32 = new W(this); f(l); } }
class W { x: mut<H>; constructor(x: mut<H>) { this.x = x; } }
function f(l: mut<W | int32>): void { g(l); }
function g(l: mut<W | int32>): void { if (is<W>(l)) l.x = new H(2); }
export function run(): void { let h = new H(1); }