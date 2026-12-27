class Box {
  v: int32;
  constructor(v: int32) { this.v = v; }
}
export function run(n: int32): int32 {
  let b: Box|null = null;
  if (n > 0) { b = new Box(n + 1); }
  if (b === null) { return -1; }
  let r: borrow<int32> = b.v;
  return r + 2;
}