function use<I extends int32>(I: (x: int32) => I, x: int32): I {
  return I(x);
}

export function run(): int32 {
  return use<int32>((x: int32) => x + 1, 41);
}
