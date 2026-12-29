interface I<X> {}
interface R<X extends I<X>> {}
class Good implements I<Good>, R<Good> {
  n: int32;
  constructor(n: int32) { this.n = n; }
}
class Bad implements I<Good> {
  m: int32;
  constructor(m: int32) { this.m = m; }
}
type Check<T extends I<U>, U> = T;
type Success = Check<Good, Good>;
type Also = Check<Bad, Good>;
export function run(x: int32): int32 {
  const g: Success = new Good(x);
  const b: Also = new Bad(x + 1);
  return g.n * 10 + b.m + 4;
}