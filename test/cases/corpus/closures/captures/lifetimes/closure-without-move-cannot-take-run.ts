class R {
  n: int32;
  constructor(n: int32) { this.n = n; }
  @drop end(this: mut<R>): void { }
}
export function run(n: int32): int32 {
  let r = new R(n);
  let k = (): int32 => {
    let j = move((): int32 => r.n);
    return j();
  };
  const observed = k();
    return observed + r.n;
}