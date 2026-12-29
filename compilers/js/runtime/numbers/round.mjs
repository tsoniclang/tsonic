// Number(value) first rounds to 53 bits. Keep the significand, guard and residue of the integer itself.
function roundWide(value, limit) {
    const magnitude = value < 0n ? -value : value;
    if (magnitude < limit) {
        return Number(value);
    }
    let unit = 1n;
    while (magnitude >= unit * limit) {
        unit <<= 1n;
    }
    const high = magnitude / unit;
    const twice = (magnitude % unit) * 2n;
    const up = twice > unit || (twice === unit && (high & 1n) !== 0n);
    const rounded = (up ? high + 1n : high) * unit;
    const result = rounded >= 1n << 128n ? Infinity : Number(rounded);
    return value < 0n ? -result : result;
}

export function round32(value) {
    return roundWide(value, 16777216n);
}

// The high half of binary32 has the bfloat16 format. These two transfers are exact on bfloat16 values.
const bits = new DataView(new ArrayBuffer(8));

export function packBFloat(value) {
    bits.setFloat32(0, value);
    return bits.getUint16(0);
}

export function expandBFloat(word) {
    bits.setUint32(0, word << 16);
    return bits.getFloat32(0);
}

// Read the exponent from binary64. Scaling by a power of two before rounding is exact,
// even for the two values on either side of a midpoint.
export function roundBFloat(value) {
    if (typeof value === "bigint") {
        return roundWide(value, 256n);
    }
    if (value === 0 || !Number.isFinite(value)) {
        return value;
    }
    bits.setFloat64(0, value);
    const exponent = (bits.getUint32(0) >>> 20) & 2047;
    const sign = Math.sign(value);
    if (exponent > 1150) {
        return sign * Infinity;
    }
    if (exponent < 889) {
        return sign * 0;
    }
    const unit = 2 ** Math.max(-133, exponent - 1030);
    const scaled = Math.abs(value) / unit,
        base = Math.floor(scaled),
        rest = scaled - base;
    const next = rest > 0.5 || (rest === 0.5 && base % 2 === 1) ? base + 1 : base;
    return sign * (exponent === 1150 && next === 256 ? Infinity : next * unit);
}
