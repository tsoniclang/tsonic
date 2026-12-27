function* down(from: owned<int32>): Sequence<int32> {
  if (from === 0) return;
  yield from;
  yield* down(from - 1);
}
export function run(from: int32): int32 {
  let sum: int32 = 0;
  for (const item of down(from)) sum = sum * 10 + item;
  return sum;
}