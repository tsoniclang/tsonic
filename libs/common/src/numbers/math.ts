import { sample } from "../random";
import {
    sqrt as nativeSqrt,
    cbrt as nativeCbrt,
    exp as nativeExp,
    log as nativeLog,
    log2 as nativeLog2,
    log10 as nativeLog10,
    sin as nativeSin,
    cos as nativeCos,
    tan as nativeTan,
    asin as nativeAsin,
    acos as nativeAcos,
    atan as nativeAtan,
    atan2 as nativeAtan2,
    sinh as nativeSinh,
    cosh as nativeCosh,
    tanh as nativeTanh,
    acosh as nativeAcosh,
    asinh as nativeAsinh,
    atanh as nativeAtanh,
    expm1 as nativeExpm1,
    log1p as nativeLog1p,
} from "platform:math";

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

    static abs(x: float64): float64 {
        return x === 0.0 ? 0.0 : x < 0.0 ? -x : x;
    }
    static ceil(x: float64): float64 {
        const whole = Math.trunc(x);
        return x > whole ? whole + 1.0 : whole;
    }
    static floor(x: float64): float64 {
        const whole = Math.trunc(x);
        return x < whole ? whole - 1.0 : whole;
    }
    static trunc(x: float64): float64 {
        if (!(x > -4503599627370496.0 && x < 4503599627370496.0) || x === 0.0) {
            return x;
        }
        if (x < 0.0 && x > -1.0) {
            return -0.0;
        }
        return float64(int64(x));
    }
    static round(x: float64): float64 {
        const whole = Math.trunc(x);
        if (whole === x) {
            return x;
        }
        const fraction = x - whole;
        if (fraction >= 0.5) {
            return whole + 1.0;
        }
        if (fraction < -0.5) {
            return whole - 1.0;
        }
        return whole;
    }
    static sign(x: float64): float64 {
        return x < 0.0 ? -1.0 : x > 0.0 ? 1.0 : x;
    }
    static sqrt(x: float64): float64 {
        return nativeSqrt(x);
    }
    static cbrt(x: float64): float64 {
        return nativeCbrt(x);
    }
    static hypot(...values: Slice<float64>): float64 {
        let scale = 0.0;
        let nan = false;
        for (const value of values) {
            const size = Math.abs(value);
            if (size === 1.0 / 0.0) {
                return size;
            }
            if (size !== size) {
                nan = true;
            }
            if (size > scale) {
                scale = size;
            }
        }
        if (nan) {
            return 0.0 / 0.0;
        }
        if (scale === 0.0) {
            return 0.0;
        }
        let sum = 0.0;
        let correction = 0.0;
        for (const value of values) {
            const unit = value / scale;
            const add = unit * unit - correction;
            const next = sum + add;
            correction = next - sum - add;
            sum = next;
        }
        return Math.sqrt(sum) * scale;
    }
    static min(...values: Slice<float64>): float64 {
        let best = 1.0 / 0.0;
        for (const value of values) {
            if (value !== value) {
                return value;
            }
            if (value < best || (value === 0.0 && best === 0.0 && 1.0 / value < 0.0)) {
                best = value;
            }
        }
        return best;
    }
    static max(...values: Slice<float64>): float64 {
        let best = -1.0 / 0.0;
        for (const value of values) {
            if (value !== value) {
                return value;
            }
            if (value > best || (value === 0.0 && best === 0.0 && 1.0 / value > 0.0)) {
                best = value;
            }
        }
        return best;
    }
    static pow(x: float64, y: float64): float64 {
        if (y !== y) {
            return y;
        }
        if ((x === 1.0 || x === -1.0) && Math.abs(y) === 1.0 / 0.0) {
            return 0.0 / 0.0;
        }
        return x ** y;
    }
    static exp(x: float64): float64 {
        return nativeExp(x);
    }
    static log(x: float64): float64 {
        return nativeLog(x);
    }
    static log2(x: float64): float64 {
        return nativeLog2(x);
    }
    static log10(x: float64): float64 {
        return nativeLog10(x);
    }
    static sin(x: float64): float64 {
        return nativeSin(x);
    }
    static cos(x: float64): float64 {
        return nativeCos(x);
    }
    static tan(x: float64): float64 {
        return nativeTan(x);
    }
    static asin(x: float64): float64 {
        return nativeAsin(x);
    }
    static acos(x: float64): float64 {
        return nativeAcos(x);
    }
    static atan(x: float64): float64 {
        return nativeAtan(x);
    }
    static atan2(y: float64, x: float64): float64 {
        return nativeAtan2(y, x);
    }
    static sinh(x: float64): float64 {
        return nativeSinh(x);
    }
    static cosh(x: float64): float64 {
        return nativeCosh(x);
    }
    static tanh(x: float64): float64 {
        return nativeTanh(x);
    }
    static acosh(x: float64): float64 {
        return nativeAcosh(x);
    }
    static asinh(x: float64): float64 {
        return nativeAsinh(x);
    }
    static atanh(x: float64): float64 {
        return nativeAtanh(x);
    }
    static clz32(x: int32): int32 {
        let bits = uint32(x);
        let count: int32 = 0;
        while (count < 32 && (bits & 0x80000000) === 0) {
            bits <<= 1;
            count += 1;
        }
        return count;
    }
    static expm1(x: float64): float64 {
        return nativeExpm1(x);
    }
    static log1p(x: float64): float64 {
        return nativeLog1p(x);
    }
    static random(): float64 {
        return sample();
    }
}
