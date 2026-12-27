function make<N extends comptime<uint32>>(): int32[N] { return [1, 2]; }
export function run(): void { make<2>(); make<3>(); }