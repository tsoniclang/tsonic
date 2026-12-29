type Signed = int8 | int16 | int32 | int64 | int128;
type Unsigned = uint8 | uint16 | uint32 | uint64 | uint128;
type Integer = Signed | Unsigned;

export function requireFit(ok: boolean): void {
    if (!ok) {
        throw new Error("The result does not fit the type");
    }
}

function divisor<I extends Integer>(b: I): void {
    if (b === 0) {
        throw new Error("Division by zero");
    }
}

export function sum<I extends Integer>(a: I, b: I, low: I, high: I): I {
    requireFit(b >= 0 ? a <= high - b : a >= low - b);
    return a + b;
}

export function difference<I extends Integer>(a: I, b: I, low: I, high: I): I {
    requireFit(b >= 0 ? a >= low + b : a <= high + b);
    return a - b;
}

export function product<I extends Integer>(a: I, b: I, low: I, high: I): I {
    // All divisions have a nonzero denominator. Never divide low by -1.
    if (a > 0) {
        requireFit(b >= low / a && b <= high / a);
    } else if (a < 0 && b > 0) {
        requireFit(a >= low / b);
    } else if (a < 0 && b < 0) {
        requireFit(a >= high / b);
    }
    return a * b;
}

// Only signed words can have this pair. Adding one to a negative
// divisor stays in range without forming a negative unsigned literal.
function minimumByMinusOne<I extends Integer>(a: I, b: I, low: I): boolean {
    return a === low && b < 0 && b + 1 === 0;
}

export function quotient<I extends Integer>(a: I, b: I, low: I): I {
    divisor(b);
    requireFit(!minimumByMinusOne(a, b, low));
    return a / b;
}

export function rest<I extends Integer>(a: I, b: I, low: I): I {
    divisor(b);
    if (minimumByMinusOne(a, b, low)) {
        return 0;
    }
    return a % b;
}

export function raised<I extends Integer>(a: I, n: uint32, low: I, high: I): I {
    let factor: I = a;
    let remaining = n;
    let result: I = 1;
    while (remaining !== 0) {
        if ((remaining & 1) !== 0) {
            result = product(result, factor, low, high);
        }
        remaining >>= 1;
        if (remaining !== 0) {
            factor = product(factor, factor, low, high);
        }
    }
    return result;
}

export function shifted<I extends Integer>(a: I, n: uint32, width: uint32, low: I, high: I): I {
    if (n >= width) {
        throw new Error("The shift count is out of range");
    }
    requireFit(a >= low >> n && a <= high >> n);
    return a << n;
}
