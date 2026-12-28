export function asciiRun(data: Slice<uint8>, mark: uint8): uint32 {
    let count: uint32 = 0;
    for (const byte of data) {
        if (byte < 32 || byte > 126 || byte === mark) break;
        count += 1;
    }
    return count;
}
