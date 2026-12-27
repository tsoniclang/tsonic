class A {
  static readonly size = 1
  b: int32
  constructor() { this.b = A.size; }
}
export function run(): int32 { return new A().b; }