function readSigned<N extends comptime<int8>>(): int8 { return N; }
export function fail0Signed(): int8 { const wrong0Signed: int16 = -129; return readSigned<wrong0Signed>(); }
export function fail1Signed(): int8 { const wrong1Signed: int16 = 128; return readSigned<wrong1Signed>(); }
function readUnsigned<N extends comptime<uint8>>(): uint8 { return N; }
export function fail0Unsigned(): uint8 { const wrong0Unsigned: int16 = -1; return readUnsigned<wrong0Unsigned>(); }
export function fail1Unsigned(): uint8 { const wrong1Unsigned: int16 = 256; return readUnsigned<wrong1Unsigned>(); }