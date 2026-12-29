export function run(x: int32): int32 {
  let v: int32 | null = null;
  try {
    v = x + 1;
  } catch (e) {
    v = null;
  }
  return v;
}