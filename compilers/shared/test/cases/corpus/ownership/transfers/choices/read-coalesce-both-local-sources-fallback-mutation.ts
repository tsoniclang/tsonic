function pair(first: int32, second: mut<int32>): int32 {
  second = second + first;
  return first * 10 + second;
}
export function run(flag: boolean, n: int32): int32 {
  let input: int32 | null = flag ? n : null;
  let fallbackValue: int32 = n + 1;
  return pair(input ?? fallbackValue, fallbackValue);
}