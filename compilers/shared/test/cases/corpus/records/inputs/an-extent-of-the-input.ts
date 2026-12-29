function last<N extends comptime<uint32>>([, b]: int32[N]): int32 { return b; }
export function run(): int32 { return last<2>([1, 2]) + last<1>([1]); }