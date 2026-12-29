function readSigned<N extends comptime<int32>>(): int32 { return N; }
export function fail0Signed(): int32 { const wrong0Signed: int64 = -2147483649; return readSigned<wrong0Signed>(); }
export function fail1Signed(): int32 { const wrong1Signed: int64 = 2147483648; return readSigned<wrong1Signed>(); }
function readUnsigned<N extends comptime<uint32>>(): uint32 { return N; }
export function fail0Unsigned(): uint32 { const wrong0Unsigned: int64 = -1; return readUnsigned<wrong0Unsigned>(); }
export function fail1Unsigned(): uint32 { const wrong1Unsigned: int64 = 4294967296; return readUnsigned<wrong1Unsigned>(); }