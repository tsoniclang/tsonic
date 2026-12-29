function t<N extends comptime<uint32>>(): uint32 { return uint32(1) << N; }
export function run(): void { if (comptime(t<33>()) === 3) return; }