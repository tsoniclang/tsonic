function narrow<T extends int32 | uint8>(value: float64): T {
  return T(value);
}

export function run(): int32 {
  let result: int32 = 0;
  try {
    result = narrow<int32>(256.5);
  } catch (e) {
    result = -1;
  }
  try {
    narrow<uint8>(256.5);
  } catch (e) {
    result = result + 1;
  }
  return result;
}
