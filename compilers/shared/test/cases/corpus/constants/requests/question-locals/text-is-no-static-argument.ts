function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const s: string = "ab"; return q<s>(); }