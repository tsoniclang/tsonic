export function run(n: int32): int32 {
  const none: int32[] = [];
  const three: uint8[] = [1, 2, 3];
  const extra: int32[] = [n];
  const total: uint32 = none.count + three.count + extra.count;
  return int32(total) + extra[0];
}