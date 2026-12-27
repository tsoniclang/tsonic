export function run(n: int32): int32 {
  let sum: int32 = 0;
  const items: int32[] = [n, n + 1];
  for (const item of items) {
    const twice = (): int32 => item + item;
    sum = sum + twice();
  }
  return sum;
}