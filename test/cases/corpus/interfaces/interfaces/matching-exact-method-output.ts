interface Drawable { draw(): int32; }
class Canvas implements Drawable {
  v: int32;
  constructor(v: int32) { this.v = v; }
  draw(): int32 { return this.v; }
}
function store(x: Drawable): int32 { return x.draw(); }
type Stored = Drawable;
function via(s: Stored): int32 { return s.draw(); }
export function run(n: int32): int32 {
  let c = new Canvas(n);
  if (n > 0) { return store(c) + 1; }
  return via(c) - 1;
}