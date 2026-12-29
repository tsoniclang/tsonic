export function run(n: int32): int32 {
  let value: int32 = n;
  let i: int32 = 0;
  while (i < 3) {
    i = i + 1;
    const taken: int32 = move(value);
    if (i < 3) {
      value = taken + 1;
      continue;
    }
    value = taken + 10;
  }
  return value;
}