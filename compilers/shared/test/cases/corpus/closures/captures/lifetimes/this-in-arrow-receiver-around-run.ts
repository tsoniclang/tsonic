class Z {
  x: int32;
  constructor(n: int32) { this.x = n; }
  r(this: mut<Z>): int32 {
    let k = (): void => { this.x = this.x + 1; };
    k();
    return this.x;
  }
}
export function run(n: int32): int32 {
  let z = new Z(n);
  return z.r();
}