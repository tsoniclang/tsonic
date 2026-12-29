interface Change<V> {
  patch(this: mut<this>, prior: V, other: this): origins<V, prior>;
}
class Cell implements Change<int32> {
  value: int32;
  constructor(value: int32) { this.value = value; }
  patch(this: mut<this>, prior: int32, other: this): int32 {
    this.value = this.value + other.value + prior;
    return prior;
  }
}
function update<T extends Change<int32>>(a: mut<T>, b: T): int32 {
  return a.patch(1, b);
}
export function run(x: int32): int32 {
  let a: Cell = new Cell(x);
  const b: Cell = new Cell(10);
  const p: int32 = update(a, b);
  return a.value * 10 + b.value + p;
}