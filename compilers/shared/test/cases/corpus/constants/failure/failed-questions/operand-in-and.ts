function t<N extends comptime<uint32>>(): uint32 { return uint32(1) << comptime(N); }
export function run(b: boolean): boolean { return b && comptime(t<33>()) === 3 && b; }