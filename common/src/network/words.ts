function padded(data: Slice<uint8>, at: uint64, end: uint64): uint32 {
    const length = uint64(data.count);
    if (at < length) return uint32(data[uint32(at)]);
    if (at === length) return 128;
    if (at < end - 8) return 0;
    const shift = uint32(end - 1 - at) * 8;
    return uint32(((length * 8) >> shift) & 255);
}

export function append(bytes: mut<uint8[]>, word: uint32): void {
    bytes.add(uint8(word >> 24));
    bytes.add(uint8((word >> 16) & 255));
    bytes.add(uint8((word >> 8) & 255));
    bytes.add(uint8(word & 255));
}

export function paddedWord(data: Slice<uint8>, pos: uint64, end: uint64): uint32 {
    return (padded(data, pos, end) << 24) | (padded(data, pos + 1, end) << 16)
        | (padded(data, pos + 2, end) << 8) | padded(data, pos + 3, end);
}
