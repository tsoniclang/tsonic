interface Mapper {
  map<F extends typefn<1>, T>(v: F<T>): int32;
}
class Box<T> {
  constructor() {}
}
class A implements Mapper {
  base: int32;
  constructor(base: int32) { this.base = base; }
  map<G extends typefn<1>, U>(x: G<U>): int32 {
    if (is<Box<U>>(x)) { return this.base; }
    return this.base + 100;
  }
}
function invoke<M extends Mapper, T>(m: M, x: Box<T>): int32 { return m.map<Box, T>(x); }
export function run(n: int32): int32 {
  let a = new A(n);
  if (n > 0) {
    let v = new Box<int32>();
    return invoke(a, v) + 10;
  }
  let w = new Box<boolean>();
  return invoke(a, w) + 20;
}