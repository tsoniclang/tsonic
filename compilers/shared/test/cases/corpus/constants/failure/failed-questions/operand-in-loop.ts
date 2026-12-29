function t<N extends comptime<uint32>>(): uint32 { return uint32(1) << comptime(N); }
export function run(): void { while (comptime(t<33>()) === 3) return; }