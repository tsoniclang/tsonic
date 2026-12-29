function q<N extends comptime<uint32>>(): uint32 { return N; }
export function run(): uint32 { const { a }: { a: uint32 } = { a: "x" }; return q<a>(); }