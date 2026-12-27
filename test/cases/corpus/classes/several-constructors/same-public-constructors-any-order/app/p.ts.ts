export class A {
  readonly n: int32;
  constructor(n: int32) { this.n = n; }
  constructor() { this.n = 1; }
}
export function run(x: int32): int32 {
  let a0 = new A();
  let a1 = new A(x);
  return a0.n + a1.n;
}