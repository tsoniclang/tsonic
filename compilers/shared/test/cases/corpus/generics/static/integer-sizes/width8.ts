function readSigned<N extends comptime<int8>>(): int8 { return N; }
const lowSigned: int16 = -128;
const highSigned: int16 = 127;
const exactSigned: uint8 = 7;
export function lowerSigned(): int8 { return readSigned<lowSigned>(); }
export function higherSigned(): int8 { return readSigned<highSigned>(); }
export function middleSigned(): int8 { return readSigned<exactSigned>(); }
function readUnsigned<N extends comptime<uint8>>(): uint8 { return N; }
const lowUnsigned: int16 = 0;
const highUnsigned: int16 = 255;
const exactUnsigned: int8 = 7;
export function lowerUnsigned(): uint8 { return readUnsigned<lowUnsigned>(); }
export function higherUnsigned(): uint8 { return readUnsigned<highUnsigned>(); }
export function middleUnsigned(): uint8 { return readUnsigned<exactUnsigned>(); }