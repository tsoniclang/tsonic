function readSigned<N extends comptime<int16>>(): int16 { return N; }
const lowSigned: int32 = -32768;
const highSigned: int32 = 32767;
const exactSigned: uint16 = 7;
export function lowerSigned(): int16 { return readSigned<lowSigned>(); }
export function higherSigned(): int16 { return readSigned<highSigned>(); }
export function middleSigned(): int16 { return readSigned<exactSigned>(); }
function readUnsigned<N extends comptime<uint16>>(): uint16 { return N; }
const lowUnsigned: int32 = 0;
const highUnsigned: int32 = 65535;
const exactUnsigned: int16 = 7;
export function lowerUnsigned(): uint16 { return readUnsigned<lowUnsigned>(); }
export function higherUnsigned(): uint16 { return readUnsigned<highUnsigned>(); }
export function middleUnsigned(): uint16 { return readUnsigned<exactUnsigned>(); }