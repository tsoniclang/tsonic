// A declared host integer has to be a bigint in its own domain.
export function require128(value, signed) {
    if (typeof value !== "bigint") throw new TypeError("Expected a bigint for a 128-bit integer");
    const reduced = signed ? BigInt.asIntN(128, value) : BigInt.asUintN(128, value);
    if (reduced !== value) throw new RangeError(signed ? "Value outside int128" : "Value outside uint128");
    return value;
}

// A DataView can begin at an arbitrary byte. Check the entire extent before a store.
function extent(view, offset) {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > view.byteLength - 16) {
        throw new RangeError("Expected sixteen bytes for a 128-bit integer");
    }
}

export function load128(view, offset, signed) {
    extent(view, offset);
    const low = view.getBigUint64(offset, true);
    const high = view.getBigUint64(offset + 8, true);
    const value = (high << 64n) | low;
    return signed ? BigInt.asIntN(128, value) : value;
}

export function store128(view, offset, signed, value) {
    extent(view, offset);
    require128(value, signed);
    view.setBigUint64(offset, value, true);
    view.setBigUint64(offset + 8, value >> 64n, true);
}
