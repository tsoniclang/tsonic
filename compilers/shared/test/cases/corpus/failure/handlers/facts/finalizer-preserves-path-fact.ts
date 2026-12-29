function note(): void {}
export function run(x: int32): int32 {
  let v: int32 | null = null;
  if (v === null) {
    try {
      v = x;
    } finally {
      note();
    }
    return v;
  }
  return 0;
}