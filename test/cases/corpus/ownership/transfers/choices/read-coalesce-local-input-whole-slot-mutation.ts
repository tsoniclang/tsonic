function pair(first: int32, second: mut<int32 | null>): int32 {
  second = null;
  return first * 10;
}
export function run(flag: boolean, n: int32): int32 {
  let input: int32 | null = flag ? n : null;
  let fallbackValue: int32 = 1;
  const r: int32 = pair(input ?? fallbackValue, input);
  return r + (input ?? 0);
}