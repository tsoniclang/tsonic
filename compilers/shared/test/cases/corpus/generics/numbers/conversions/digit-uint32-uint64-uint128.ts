function digit<I extends uint32 | uint64 | uint128>(code: uint32): I {
  return I(code - 48);
}

export function run(): int32 {
  const a: uint32 = digit<uint32>(49);
  const b: uint64 = digit<uint64>(50);
  const c: uint128 = digit<uint128>(51);
  return int32(a) + int32(b) + int32(c);
}
