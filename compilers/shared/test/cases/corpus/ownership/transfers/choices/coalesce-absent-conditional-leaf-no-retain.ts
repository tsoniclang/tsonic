function pair(first: int32, second: mut<int32 | null>): int32 {
  second = null;
  return first * 10 + 1;
}
export function run(flag: boolean, n: int32): int32 {
  let input: int32 | null = null;
  let other: int32 = n + 1;
  if (input === null) {
    return pair((flag ? input : other) ?? 0, input);
  }
  return 0;
}