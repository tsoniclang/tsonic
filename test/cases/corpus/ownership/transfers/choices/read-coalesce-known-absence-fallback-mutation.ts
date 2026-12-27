function pair(first: int32, second: mut<int32>): int32 {
  second = second + first;
  return first * 10 + second;
}
export function run(n: int32): int32 {
  let fallbackValue: int32 = n;
  return pair(null ?? fallbackValue, fallbackValue);
}