function make<N extends comptime<uint32>>(): int32[N] { return [1, 2]; }
export function run(): int32[2] { return make<2>(); }