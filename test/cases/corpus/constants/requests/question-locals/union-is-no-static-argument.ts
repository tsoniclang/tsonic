function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const x: uint32 | null = 3; return q<x>(); }