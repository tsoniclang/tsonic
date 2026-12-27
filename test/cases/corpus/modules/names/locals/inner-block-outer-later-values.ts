export function pick(b: boolean): int32 {
  if (b) {
    const x: int32 = 1;
    return x;
  }
  const x: int32 = 2;
  return x;
}