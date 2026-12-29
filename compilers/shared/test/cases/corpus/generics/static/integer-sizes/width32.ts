function readSigned<N extends comptime<int32>>(): int32 { return N; }
const lowSigned: int64 = -2147483648;
const highSigned: int64 = 2147483647;
const exactSigned: uint32 = 7;
export function lowerSigned(): int32 { return readSigned<lowSigned>(); }
export function higherSigned(): int32 { return readSigned<highSigned>(); }
export function middleSigned(): int32 { return readSigned<exactSigned>(); }
function readUnsigned<N extends comptime<uint32>>(): uint32 { return N; }
const lowUnsigned: int64 = 0;
const highUnsigned: int64 = 4294967295;
const exactUnsigned: int32 = 7;
export function lowerUnsigned(): uint32 { return readUnsigned<lowUnsigned>(); }
export function higherUnsigned(): uint32 { return readUnsigned<highUnsigned>(); }
export function middleUnsigned(): uint32 { return readUnsigned<exactUnsigned>(); }