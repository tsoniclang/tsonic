function t<N extends comptime<uint32>>(): uint32 { return uint32(1) << comptime(N); }
export function run(): uint32 { return comptime(t<33>()) === 3 ? 1 : 2; }