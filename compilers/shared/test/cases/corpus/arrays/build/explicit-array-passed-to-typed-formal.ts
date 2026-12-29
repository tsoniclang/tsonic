function take(value: uint32[2]): int32 { return value[1] === 4294967295 ? int32(value[0]) + 7 : 0; }
export function run(n: int32): int32 { return take([uint32(n), 4294967295]); }