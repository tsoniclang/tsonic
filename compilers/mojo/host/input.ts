// The bytes of a file.
export type ByteWidth = uint64;

export class InputBytes {
    readonly content: uint8[];

    constructor(content: owned<uint8[]>) {
        this.content = move(content);
    }
}

// The bytes, if they still exist. Here they always do.
export function holdBytes(bytes: InputBytes): borrow<InputBytes | null> {
    return bytes;
}

export function requestWidth(count: uint32): ByteWidth {
    return uint64(count);
}

export function narrowWidth(width: ByteWidth): uint32 | null {
    return width > 4294967295 ? null : uint32(width);
}

export function byteWidth(bytes: InputBytes): ByteWidth {
    return uint64(bytes.content.count);
}
