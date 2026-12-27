function length<N extends comptime<uint32>>(): uint32 { return N; }

function delta(n: int8): int8 { return checked(n + 1); }
export function read(): uint32 { const bad = delta(127); return length<bad>(); }