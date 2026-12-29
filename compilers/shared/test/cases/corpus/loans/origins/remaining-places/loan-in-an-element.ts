class Value { n: int32; constructor() { this.n = 2; } }
class View { x: mut<Value>; constructor(x: mut<Value>) { this.x = x; } }
class Outer { inner: View; constructor(x: mut<Value>) { this.inner = new View(x); } }
export function run(): int32 { let value = new Value(); { let xs: Outer[] = [new Outer(value)]; xs[0].inner.x.n += 5; } return value.n; }