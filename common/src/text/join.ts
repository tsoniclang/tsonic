export function joinBytes(parts: Slice<uint8[]>): uint8[] {
    let total: uint32 = 0;
    for (const part of parts) {
        if (part.count > 4294967295 - total) throw new Error("ERR_OUT_OF_RANGE: The buffer is too large");
        total += part.count;
    }
    let result: uint8[] = [];
    result.reserve(total);
    for (const part of parts) {
        for (const byte of part) result.add(byte);
    }
    return move(result);
}
