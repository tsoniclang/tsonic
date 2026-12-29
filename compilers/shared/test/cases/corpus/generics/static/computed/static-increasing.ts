function grow<N extends comptime<uint32>>(): uint32 { const k = N + 1; return grow<k>(); }
export function run(): uint32 { return grow<1>(); }