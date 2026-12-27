function make<N extends comptime<uint32>>(): int32[N] { return new int32[N](); }
export function run(): int32 { return make<4>()[3]; }