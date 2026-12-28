// A host callback lends the input only for this call.
export function ownedBytes(source: Slice<uint8>): uint8[] {
    let result: uint8[] = [];
    result.reserve(source.count);
    for (const byte of source) result.add(byte);
    return move(result);
}
