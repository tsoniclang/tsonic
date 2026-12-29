function readSigned<N extends comptime<int16>>(): int16 { return N; }
export function fail0Signed(): int16 { const wrong0Signed: int32 = -32769; return readSigned<wrong0Signed>(); }
export function fail1Signed(): int16 { const wrong1Signed: int32 = 32768; return readSigned<wrong1Signed>(); }
function readUnsigned<N extends comptime<uint16>>(): uint16 { return N; }
export function fail0Unsigned(): uint16 { const wrong0Unsigned: int32 = -1; return readUnsigned<wrong0Unsigned>(); }
export function fail1Unsigned(): uint16 { const wrong1Unsigned: int32 = 65536; return readUnsigned<wrong1Unsigned>(); }