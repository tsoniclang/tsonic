function runtime(): int32 {
  return 7 / 0;
}
export function run(flag: boolean): int32 {
  if (flag) {
    return runtime();
  }
  return 11;
}