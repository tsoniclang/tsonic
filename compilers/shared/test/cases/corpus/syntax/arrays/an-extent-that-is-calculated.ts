const width: uint32 = 4;
export function run<N extends comptime<uint32>>(a: int32[width], b: int32[N], c: int32[2][width]): void {}