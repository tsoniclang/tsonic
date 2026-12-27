class D { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<D>): void { const k = this.n; } }
class T { x: D; y: D; z: D; constructor(b: boolean, g: boolean) {
  if (b) { this.x = new D(1); this.y = new D(2); } else { this.y = new D(2); this.x = new D(1); }
  if (g) throw new Error("no"); this.z = new D(3); } }
export function f(b: boolean, g: boolean): void { const t = new T(b, g); }