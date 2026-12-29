interface Drawable { draw(): int32; }
interface Resizable { resize(this: mut<this>, size: uint32): void; }
class Pixel implements Drawable, Resizable {
  v: int32;
  constructor(v: int32) { this.v = v; }
  draw(): int32 { return this.v; }
  resize(this: mut<Pixel>, amount: uint32): void { this.v = this.v + int32(amount); }
}
class Coincidence { draw(): int32 { return 5; } }
function through(d: Drawable): int32 { return d.draw(); }
export function run(n: int32): int32 {
  let p = new Pixel(n);
  let amount: uint32 = 2;
  p.resize(amount);
  if (n > 0) { return through(p); }
  return new Coincidence().draw() + n;
}