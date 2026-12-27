function twice<N extends comptime<int32>>(): int32 { return comptime(N * 2); }
const four: uint32 = uint32(twice<2>());
export function a(): int32[four] { return new int32[four](); }
export function b(): int32 { return 2; }