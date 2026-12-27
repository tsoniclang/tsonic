class A {}
class B {}
function f(x: A): int32 { return 1; }
function f(y: B): int32 { return 2; }
export function run(flag: boolean): int32 {
  if (flag) { return f(new A()); }
  return f(new B());
}