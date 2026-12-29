class R { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<R>): void { } }
export function run(): int32 {
  let n = 1;
  let r = new R(1);
  const k = move((): int32 => {
    return n + r.n;
  });
  n = 2;
  r = new R(2);
  return k() + n;
}