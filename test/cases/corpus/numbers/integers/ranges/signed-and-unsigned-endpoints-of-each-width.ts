export function run(): boolean {
    const lo8: int8 = -128;
    const hi8: int8 = 127;
    const zero8: uint8 = 0;
    const max8: uint8 = 255;
    if (lo8 + hi8 !== -1 || max8 <= zero8 || max8 / 2 !== uint8(hi8)) return false;
    const lo16: int16 = -32768;
    const hi16: int16 = 32767;
    const zero16: uint16 = 0;
    const max16: uint16 = 65535;
    if (lo16 + hi16 !== -1 || max16 <= zero16 || max16 / 2 !== uint16(hi16)) return false;
    const lo32: int32 = -2147483648;
    const hi32: int32 = 2147483647;
    const zero32: uint32 = 0;
    const max32: uint32 = 4294967295;
    if (lo32 + hi32 !== -1 || max32 <= zero32 || max32 / 2 !== uint32(hi32)) return false;
    const lo64: int64 = -9223372036854775808;
    const hi64: int64 = 9223372036854775807;
    const zero64: uint64 = 0;
    const max64: uint64 = 18446744073709551615;
    if (lo64 + hi64 !== -1 || max64 <= zero64 || max64 / 2 !== uint64(hi64)) return false;
    return true;
}