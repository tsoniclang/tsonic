interface S { area(): int32; }
class A implements S {
  constructor() {}
  area(): int32 { return 1; }
}
class B implements S {
  constructor() {}
  area(): int32 { return 2; }
}
class A2 implements S {
  constructor() {}
  area(): int32 { return 3; }
}
function f(p: int32): S {
  return p > 1 ? new A() : p > 0 ? new B() : new A2();
}
export function run(p: int32): int32 {
  const s: S = f(p);
  return s.area() * 100 + p;
}