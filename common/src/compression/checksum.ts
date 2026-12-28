export function crc32(data: Slice<uint8>, seed: uint32): uint32 {
    let value = seed ^ 0xffffffff;
    for (const byte of data) {
        value ^= uint32(byte);
        for (let bit: uint32 = 0; bit < 8; bit += 1) {
            if ((value & 1) === 0) value = value >> 1;
            else value = (value >> 1) ^ 0xedb88320;
        }
    }
    return value ^ 0xffffffff;
}
