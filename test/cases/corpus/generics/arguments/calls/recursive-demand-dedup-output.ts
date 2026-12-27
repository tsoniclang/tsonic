function loop<T>(n: int32): int32 {
  if (n > 0) { return loop<T>(n - 1); }
  if (is<T>(n)) { return 10; }
  return 20;
}
export function run(flag: boolean): int32 {
  if (flag) { return loop<int32>(2); }
  return loop<string>(3);
}