function convert<A extends int32 | int8, B extends int32 | int8>(value: A): B {
  return B(value);
}

export function run(): int32 {
  const n: int8 = convert<int32, int8>(300);
  const w: int32 = convert<int8, int32>(n);
  const neg: int8 = convert<int32, int8>(-1);
  return w + int32(neg);
}
