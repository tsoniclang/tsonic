class Map<F extends typefn<1>> { constructor() {} }
class Wrap<T> { constructor() {} }
class Other<T> { constructor() {} }
function label(value: Map<Wrap>|Other<int32>): boolean {
  return is<Map<_>>(value);
}
export function run(n: int32): int32 {
  if (n > 0) {
    let m = new Map<Wrap>();
    if (label(m)) { return n + 1; }
    return n + 2;
  }
  let o = new Other<int32>();
  if (label(o)) { return n + 3; }
  return n + 4;
}