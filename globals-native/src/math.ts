import { isFinite as finiteValue, isNaN as nanValue } from "./number";
export { Math } from "common:numbers/math";

export class Number {
    private constructor() {}

    static readonly EPSILON: float64 = 2.220446049250313e-16;
    static readonly MAX_VALUE: float64 = 1.7976931348623157e308;
    static readonly MIN_VALUE: float64 = 5e-324;
    static readonly MAX_SAFE_INTEGER: float64 = 9007199254740991;
    static readonly MIN_SAFE_INTEGER: float64 = -9007199254740991;

    static isFinite(value: float64): boolean {
        return finiteValue(value);
    }

    static isInteger(value: float64): boolean {
        return finiteValue(value) && value % 1.0 === 0.0;
    }

    static isNaN(value: float64): boolean {
        return nanValue(value);
    }

    static isSafeInteger(value: float64): boolean {
        return Number.isInteger(value)
            && value >= -9007199254740991.0 && value <= 9007199254740991.0;
    }
}
