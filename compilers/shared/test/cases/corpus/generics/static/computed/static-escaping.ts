function make<N extends comptime<uint32>>() { const width = N + 1; return new int32[width](); }
export function run(): void { make<2>(); }