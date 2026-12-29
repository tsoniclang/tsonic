// The factor is multiplied by itself only while a digit of the exponent is left.

// The low 32 bits, as a signed number.
export function power(base, exponent) {
    let result = 1;
    for (let factor = base, rest = exponent; rest !== 0; rest >>>= 1) {
        if ((rest & 1) !== 0) {
            result = Math.imul(result, factor);
        }
        factor = Math.imul(factor, factor);
    }
    return result;
}

// Reduce each product to the domain width before the next multiplication.
export function powerWide(base, exponent, width) {
    let result = 1n;
    for (let factor = base, rest = exponent; rest !== 0; rest >>>= 1) {
        if ((rest & 1) !== 0) {
            result = BigInt.asUintN(width, result * factor);
        }
        if (rest > 1) {
            factor = BigInt.asUintN(width, factor * factor);
        }
    }
    return result;
}

// Exact up to 2^53. A larger result is rounded or infinite, and stays larger.
export function exactPower(base, exponent) {
    let result = 1;
    for (let factor = base, rest = exponent; rest !== 0; rest >>>= 1) {
        if ((rest & 1) !== 0) {
            result *= factor;
        }
        factor *= factor;
    }
    return result;
}

// Beyond the width only zero and units can fit. Preserve parity for negative bases.
export function exactPowerWide(base, exponent, width) {
    return base ** BigInt(exponent < width ? exponent : width + (exponent % 2));
}
