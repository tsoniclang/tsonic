// A declared host integer has to be a bigint in its own domain.
export function require128(value, signed) {
    if (typeof value !== "bigint") {
        throw new TypeError("Expected a bigint for a 128-bit integer");
    }
    const reduced = signed ? BigInt.asIntN(128, value) : BigInt.asUintN(128, value);
    if (reduced !== value) {
        throw new RangeError(signed ? "Value outside int128" : "Value outside uint128");
    }
    return value;
}
