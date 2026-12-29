class First implements Clone,Movable,Copy {
  value: int32;
  constructor(value: int32) { this.value = value; }
  get(): int32 { return this.value; }
}
class Second implements Copy,Movable,Clone {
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
    first.value = 0; let copied = held.clone();
    let second = new Second(n + 1);
    let copied2 = second.clone();
    return copied.get() * 10 + copied2.get();
  }
  let a = new Second(-n);
  const held = g(a); if (held === null) return 0;
  let b = new First(-n + 1);
  let c = b.clone();
  a.value = 0; let d = held.clone();
  return d.get() * 10 + c.get();
}