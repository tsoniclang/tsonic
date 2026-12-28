export function bigWord(data: Slice<uint8>, at: uint32): uint32 {
    return (uint32(data[at]) << 24) | (uint32(data[at + 1]) << 16)
        | (uint32(data[at + 2]) << 8) | uint32(data[at + 3]);
}

export function littleWord(data: Slice<uint8>, at: uint32): uint32 {
    return uint32(data[at]) | (uint32(data[at + 1]) << 8)
        | (uint32(data[at + 2]) << 16) | (uint32(data[at + 3]) << 24);
}

export function append(bytes: mut<uint8[]>, value: uint64, count: uint32, little: boolean): void {
    for (let i: uint32 = 0; i < count; i += 1) {
        const position = little ? i : count - i - 1;
        bytes.push(uint8((value >> (position * 8)) & 255));
    }
}
