import { isFinite as finiteValue, isNaN as nanValue } from "./number";

// Owns the Math class and its native declarations.
declare function nativeAbs(x: float64): float64;
declare function nativeCeil(x: float64): float64;
declare function nativeFloor(x: float64): float64;
declare function nativeTrunc(x: float64): float64;
declare function nativeRound(x: float64): float64;
declare function nativeSign(x: float64): float64;
declare function nativeSqrt(x: float64): float64;
declare function nativeCbrt(x: float64): float64;
declare function nativeHypot(values: Slice<float64>): float64;
declare function nativeMin(values: Slice<float64>): float64;
declare function nativeMax(values: Slice<float64>): float64;
declare function nativePow(x: float64, y: float64): float64;
declare function nativeExp(x: float64): float64;
declare function nativeLog(x: float64): float64;
declare function nativeLog2(x: float64): float64;
declare function nativeLog10(x: float64): float64;
declare function nativeSin(x: float64): float64;
declare function nativeCos(x: float64): float64;
declare function nativeTan(x: float64): float64;
declare function nativeAsin(x: float64): float64;
declare function nativeAcos(x: float64): float64;
declare function nativeAtan(x: float64): float64;
declare function nativeAtan2(y: float64, x: float64): float64;
declare function nativeSinh(x: float64): float64;
declare function nativeCosh(x: float64): float64;
declare function nativeTanh(x: float64): float64;
declare function nativeAcosh(x: float64): float64;
declare function nativeAsinh(x: float64): float64;
declare function nativeAtanh(x: float64): float64;
declare function nativeClz32(x: int32): int32;
declare function nativeExpm1(x: float64): float64;
declare function nativeFround(x: float64): float64;
declare function nativeImul(x: int32, y: int32): int32;
declare function nativeLog1p(x: float64): float64;
declare function nativeRandom(): float64;

export class Math {
    private constructor() {}

    static readonly E: float64 = 2.718281828459045;
    static readonly LN10: float64 = 2.302585092994046;
    static readonly LN2: float64 = 0.6931471805599453;
    static readonly LOG10E: float64 = 0.4342944819032518;
    static readonly LOG2E: float64 = 1.4426950408889634;
    static readonly PI: float64 = 3.141592653589793;
    static readonly SQRT1_2: float64 = 0.7071067811865476;
    static readonly SQRT2: float64 = 1.4142135623730951;

    static abs(x: float64): float64 { return nativeAbs(x); }
    static ceil(x: float64): float64 { return nativeCeil(x); }
    static floor(x: float64): float64 { return nativeFloor(x); }
    static trunc(x: float64): float64 { return nativeTrunc(x); }
    static round(x: float64): float64 { return nativeRound(x); }
    static sign(x: float64): float64 { return nativeSign(x); }
    static sqrt(x: float64): float64 { return nativeSqrt(x); }
    static cbrt(x: float64): float64 { return nativeCbrt(x); }
    static hypot(...values: Slice<float64>): float64 { return nativeHypot(values); }
    static min(...values: Slice<float64>): float64 { return nativeMin(values); }
    static max(...values: Slice<float64>): float64 { return nativeMax(values); }
    static pow(x: float64, y: float64): float64 { return nativePow(x, y); }
    static exp(x: float64): float64 { return nativeExp(x); }
    static log(x: float64): float64 { return nativeLog(x); }
    static log2(x: float64): float64 { return nativeLog2(x); }
    static log10(x: float64): float64 { return nativeLog10(x); }
    static sin(x: float64): float64 { return nativeSin(x); }
    static cos(x: float64): float64 { return nativeCos(x); }
    static tan(x: float64): float64 { return nativeTan(x); }
    static asin(x: float64): float64 { return nativeAsin(x); }
    static acos(x: float64): float64 { return nativeAcos(x); }
    static atan(x: float64): float64 { return nativeAtan(x); }
    static atan2(y: float64, x: float64): float64 { return nativeAtan2(y, x); }
    static sinh(x: float64): float64 { return nativeSinh(x); }
    static cosh(x: float64): float64 { return nativeCosh(x); }
    static tanh(x: float64): float64 { return nativeTanh(x); }
    static acosh(x: float64): float64 { return nativeAcosh(x); }
    static asinh(x: float64): float64 { return nativeAsinh(x); }
    static atanh(x: float64): float64 { return nativeAtanh(x); }
    static clz32(x: int32): int32 { return nativeClz32(x); }
    static expm1(x: float64): float64 { return nativeExpm1(x); }
    static fround(x: float64): float64 { return nativeFround(x); }
    static imul(x: int32, y: int32): int32 { return nativeImul(x, y); }
    static log1p(x: float64): float64 { return nativeLog1p(x); }
    static random(): float64 { return nativeRandom(); }
}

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
