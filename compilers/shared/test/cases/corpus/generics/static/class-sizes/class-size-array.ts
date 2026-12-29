class I<N extends comptime<int32>> { static readonly arr: int32[2] = [N, N + 1]; constructor() {} two(): int32 { return I.arr[1]; } }
export function run(): int32 { return new I<4>().two(); }