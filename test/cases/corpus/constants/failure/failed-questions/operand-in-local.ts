function t<N extends comptime<uint32>>(): uint32 { return uint32(1) << comptime(N); }
export function run(): void { const m = comptime(t<33>()); if (m === 3) return; }