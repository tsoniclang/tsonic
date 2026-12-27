function note(): void {}
export function run(x: int32): int32 {
  let v: int32 | null = x;
  try {
    try { v = null; } finally { v = x + 2; }
  } finally {
    note();
  }
  return v;
}