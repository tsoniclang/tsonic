function readSigned<N extends comptime<int64>>(): int64 { return N; }
const lowSigned: int64 = -9223372036854775808;
const highSigned: int64 = 9223372036854775807;
const exactSigned: uint64 = 7;
export function lowerSigned(): int64 { return readSigned<lowSigned>(); }
export function higherSigned(): int64 { return readSigned<highSigned>(); }
export function middleSigned(): int64 { return readSigned<exactSigned>(); }
function readUnsigned<N extends comptime<uint64>>(): uint64 { return N; }
const lowUnsigned: int64 = 0;
const highUnsigned: uint64 = 18446744073709551615;
const exactUnsigned: int64 = 7;
export function lowerUnsigned(): uint64 { return readUnsigned<lowUnsigned>(); }
export function higherUnsigned(): uint64 { return readUnsigned<highUnsigned>(); }
export function middleUnsigned(): uint64 { return readUnsigned<exactUnsigned>(); }