function write(left: mut<int32>, right: int32): void {
  left = right;
}
export function run(n: int32): int32 {
  let value: int32 = n;
  write(value, false ? move(value) : n + 5);
  value += 1;
  return value;
}