class Picture implements ImplicitlyCopyable {
  pixel: Point;
  constructor(x: int32) { this.pixel = new Point(x); }
  duplicate(): Picture { return this; }
  read(): Point { return this.pixel; }
  clone(): Picture { return copy(this); }
}
class Point implements ImplicitlyCopyable {
  x: int32;
  constructor(x: int32) { this.x = x; }
}
export function run(n: int32): int32 {
  let a = new Picture(n);
  let readPoint: Point = a.read();
  a.pixel.x = n + 50;
  let readVal: int32 = readPoint.x;
  let b = new Picture(n);
  let dup: Picture = b.duplicate();
  b.pixel.x = n + 60;
  let dupVal: int32 = dup.pixel.x;
  let c = new Picture(n);
  let cloned: Picture = c.clone();
  c.pixel.x = n + 70;
  let cloneVal: int32 = cloned.pixel.x;
  return readVal + dupVal * 10 + cloneVal * 100;
}