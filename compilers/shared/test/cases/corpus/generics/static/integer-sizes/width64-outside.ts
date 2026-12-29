function readSigned<N extends comptime<int64>>(): int64 { return N; }
export function fail0Signed(): int64 { const wrong0Signed: uint64 = 9223372036854775808; return readSigned<wrong0Signed>(); }
function readUnsigned<N extends comptime<uint64>>(): uint64 { return N; }
export function fail0Unsigned(): uint64 { const wrong0Unsigned: int64 = -1; return readUnsigned<wrong0Unsigned>(); }