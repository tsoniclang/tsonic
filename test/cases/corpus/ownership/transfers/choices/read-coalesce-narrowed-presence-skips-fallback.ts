function pair(first: int32, second: mut<int32>): int32 {
  second = second + first;
  return first * 10 + second;
}
export function run(present: boolean, n: int32): int32 {
  let input: int32 | null = present ? n : null;
  let fallbackValue: int32 = n + 1;
  if (input !== null) {
    return pair(input ?? fallbackValue, fallbackValue);
  }
  return -1;
}