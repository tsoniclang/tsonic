import { bfloat16 } from "lang:numbers";
import {
    sqrtSingle,
    sqrtDouble,
    rsqrtSingle,
    rsqrtDouble,
    expSingle,
    expDouble,
    exp2Single,
    exp2Double,
    logSingle,
    logDouble,
    log2Single,
    log2Double,
    log10Single,
    log10Double,
    sinSingle,
    sinDouble,
    cosSingle,
    cosDouble,
    tanhSingle,
    tanhDouble,
    powSingle,
    powDouble,
    fmaSingle,
    fmaDouble,
    floorSingle,
    floorDouble,
    ceilSingle,
    ceilDouble,
    truncSingle,
    truncDouble,
} from "./scalar";

type Numeric = int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64 | float16 | bfloat16 | float32 | float64;

export function abs<T extends Numeric>(x: T): T {
    if (x === 0) {
        return 0;
    }
    return x < 0 ? 0 - x : x;
}

export function min<T extends Numeric>(x: T, y: T): T {
    return y !== y || y < x ? y : x;
}

export function max<T extends Numeric>(x: T, y: T): T {
    return y !== y || y > x ? y : x;
}

export function sqrt(x: float16): float16 {
    return float16(sqrtSingle(float32(x)));
}
export function sqrt(x: bfloat16): bfloat16 {
    return bfloat16(sqrtSingle(float32(x)));
}
export function sqrt(x: float32): float32 {
    return sqrtSingle(x);
}
export function sqrt(x: float64): float64 {
    return sqrtDouble(x);
}

export function rsqrt(x: float16): float16 {
    return float16(rsqrtSingle(float32(x)));
}
export function rsqrt(x: bfloat16): bfloat16 {
    return bfloat16(rsqrtSingle(float32(x)));
}
export function rsqrt(x: float32): float32 {
    return rsqrtSingle(x);
}
export function rsqrt(x: float64): float64 {
    return rsqrtDouble(x);
}

export function exp(x: float16): float16 {
    return float16(expSingle(float32(x)));
}
export function exp(x: bfloat16): bfloat16 {
    return bfloat16(expSingle(float32(x)));
}
export function exp(x: float32): float32 {
    return expSingle(x);
}
export function exp(x: float64): float64 {
    return expDouble(x);
}

export function exp2(x: float16): float16 {
    return float16(exp2Single(float32(x)));
}
export function exp2(x: bfloat16): bfloat16 {
    return bfloat16(exp2Single(float32(x)));
}
export function exp2(x: float32): float32 {
    return exp2Single(x);
}
export function exp2(x: float64): float64 {
    return exp2Double(x);
}

export function log(x: float16): float16 {
    return float16(logSingle(float32(x)));
}
export function log(x: bfloat16): bfloat16 {
    return bfloat16(logSingle(float32(x)));
}
export function log(x: float32): float32 {
    return logSingle(x);
}
export function log(x: float64): float64 {
    return logDouble(x);
}

export function log2(x: float16): float16 {
    return float16(log2Single(float32(x)));
}
export function log2(x: bfloat16): bfloat16 {
    return bfloat16(log2Single(float32(x)));
}
export function log2(x: float32): float32 {
    return log2Single(x);
}
export function log2(x: float64): float64 {
    return log2Double(x);
}

export function log10(x: float16): float16 {
    return float16(log10Single(float32(x)));
}
export function log10(x: bfloat16): bfloat16 {
    return bfloat16(log10Single(float32(x)));
}
export function log10(x: float32): float32 {
    return log10Single(x);
}
export function log10(x: float64): float64 {
    return log10Double(x);
}

export function sin(x: float16): float16 {
    return float16(sinSingle(float32(x)));
}
export function sin(x: bfloat16): bfloat16 {
    return bfloat16(sinSingle(float32(x)));
}
export function sin(x: float32): float32 {
    return sinSingle(x);
}
export function sin(x: float64): float64 {
    return sinDouble(x);
}

export function cos(x: float16): float16 {
    return float16(cosSingle(float32(x)));
}
export function cos(x: bfloat16): bfloat16 {
    return bfloat16(cosSingle(float32(x)));
}
export function cos(x: float32): float32 {
    return cosSingle(x);
}
export function cos(x: float64): float64 {
    return cosDouble(x);
}

export function tanh(x: float16): float16 {
    return float16(tanhSingle(float32(x)));
}
export function tanh(x: bfloat16): bfloat16 {
    return bfloat16(tanhSingle(float32(x)));
}
export function tanh(x: float32): float32 {
    return tanhSingle(x);
}
export function tanh(x: float64): float64 {
    return tanhDouble(x);
}

export function pow(x: float16, y: float16): float16 {
    return float16(powSingle(float32(x), float32(y)));
}
export function pow(x: bfloat16, y: bfloat16): bfloat16 {
    return bfloat16(powSingle(float32(x), float32(y)));
}
export function pow(x: float32, y: float32): float32 {
    return powSingle(x, y);
}
export function pow(x: float64, y: float64): float64 {
    return powDouble(x, y);
}

export function fma(x: float16, y: float16, z: float16): float16 {
    return float16(fmaSingle(float32(x), float32(y), float32(z)));
}
export function fma(x: bfloat16, y: bfloat16, z: bfloat16): bfloat16 {
    return bfloat16(fmaSingle(float32(x), float32(y), float32(z)));
}
export function fma(x: float32, y: float32, z: float32): float32 {
    return fmaSingle(x, y, z);
}
export function fma(x: float64, y: float64, z: float64): float64 {
    return fmaDouble(x, y, z);
}

export function floor(x: float16): float16 {
    return float16(floorSingle(float32(x)));
}
export function floor(x: bfloat16): bfloat16 {
    return bfloat16(floorSingle(float32(x)));
}
export function floor(x: float32): float32 {
    return floorSingle(x);
}
export function floor(x: float64): float64 {
    return floorDouble(x);
}

export function ceil(x: float16): float16 {
    return float16(ceilSingle(float32(x)));
}
export function ceil(x: bfloat16): bfloat16 {
    return bfloat16(ceilSingle(float32(x)));
}
export function ceil(x: float32): float32 {
    return ceilSingle(x);
}
export function ceil(x: float64): float64 {
    return ceilDouble(x);
}

export function trunc(x: float16): float16 {
    return float16(truncSingle(float32(x)));
}
export function trunc(x: bfloat16): bfloat16 {
    return bfloat16(truncSingle(float32(x)));
}
export function trunc(x: float32): float32 {
    return truncSingle(x);
}
export function trunc(x: float64): float64 {
    return truncDouble(x);
}
