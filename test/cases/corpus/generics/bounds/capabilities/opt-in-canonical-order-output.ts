class First implements Copyable,Movable,ImplicitlyCopyable {
  value: int32;
  constructor(value: int32) { this.value = value; }
  get(): int32 { return this.value; }
}
class Second implements ImplicitlyCopyable,Movable,Copyable {
  value: int32;
  constructor(value: int32) { this.value = value; }
  get(): int32 { return this.value; }
}
function f(x: First|null): First|null { return x; }
function g(x: Second|null): Second|null { return x; }
export function run(n: int32): int32 {
  if (n > 0) {
    let first = new First(n);
    const held = f(first); if (held === null) return 0;
    first.value = 0; let copied = copy(held);
    let second = new Second(n + 1);
    let copied2 = copy(second);
    return copied.get() * 10 + copied2.get();
  }
  let a = new Second(-n);
  const held = g(a); if (held === null) return 0;
  let b = new First(-n + 1);
  let c = copy(b);
  a.value = 0; let d = copy(held);
  return d.get() * 10 + c.get();
}