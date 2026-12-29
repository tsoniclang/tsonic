interface A { f(x: int32): int32; }
interface B { f(x: boolean): boolean; }
class Impl implements A, B {
  constructor() {}
  f(x: int32): int32 { return x + 100; }
  f(x: boolean): boolean { return x; }
}
function chooseInt<T extends A & B>(item: T, v: int32): int32 {
  return (item.f)(v);
}
function chooseBool<T extends B & A>(item: T, v: boolean): boolean {
  return (item.f)(v);
}
export function run(x: int32, b: boolean): int32 {
  const item: Impl = new Impl();
  const n: int32 = chooseInt(item, x);
  const r: boolean = chooseBool(item, b);
  return n + (r ? 1000 : 2000);
}