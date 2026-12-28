// Number formatting and plural rules resolve the same two precision modes.
export function repeat(symbol: string, count: int32): string {
    let result = "";
    for (let i: int32 = 0; i < count; i += 1) result += symbol;
    return result;
}

export class Digits {
    readonly minimumIntegerDigits: int32;
    readonly minimumFractionDigits: int32 | null;
    readonly maximumFractionDigits: int32 | null;
    readonly minimumSignificantDigits: int32 | null;
    readonly maximumSignificantDigits: int32 | null;

    constructor(integer: int32 | null, lower: int32 | null, upper: int32 | null,
        first: int32 | null, last: int32 | null) {
        const minimum: int32 = integer ?? 1;
        if (minimum < 1 || minimum > 21) throw new Error("ERR_INVALID_ARG_VALUE: Invalid minimumIntegerDigits");
        this.minimumIntegerDigits = minimum;
        if (first !== null || last !== null) {
            const a: int32 = first ?? 1;
            const b: int32 = last ?? 21;
            if (a < 1 || b < a || b > 21) throw new Error("ERR_INVALID_ARG_VALUE: Invalid significant digits");
            this.minimumFractionDigits = null;
            this.maximumFractionDigits = null;
            this.minimumSignificantDigits = a;
            this.maximumSignificantDigits = b;
        } else {
            const a: int32 = lower ?? 0;
            const b: int32 = upper ?? (a > 3 ? a : 3);
            if (a < 0 || b < a || b > 100) throw new Error("ERR_INVALID_ARG_VALUE: Invalid fraction digits");
            this.minimumFractionDigits = a;
            this.maximumFractionDigits = b;
            this.minimumSignificantDigits = null;
            this.maximumSignificantDigits = null;
        }
    }

    width(): string {
        return "integer-width/+" + repeat("0", this.minimumIntegerDigits);
    }

    skeleton(): string {
        const significant = this.minimumSignificantDigits;
        if (significant !== null) {
            const maximum = this.maximumSignificantDigits ?? significant;
            return this.width() + " " + repeat("@", significant) + repeat("#", maximum - significant);
        }
        const minimum: int32 = this.minimumFractionDigits ?? 0;
        const maximum: int32 = this.maximumFractionDigits ?? minimum;
        if (maximum === 0) return this.width() + " precision-integer";
        return this.width() + " ." + repeat("0", minimum) + repeat("#", maximum - minimum);
    }
}
