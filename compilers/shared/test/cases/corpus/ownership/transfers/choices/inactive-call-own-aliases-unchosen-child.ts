function alias(writer: mut<int32>, input: int32): boolean {
  writer = writer + input;
  return true;
}
export function run(x: int32): int32 {
  let first: int32 = x;
  let second: int32 = x + 1;
  const ok: boolean = true || alias(first, false ? first : second);
  return ok ? first * 10 + 1 : first * 10 + 2;
}