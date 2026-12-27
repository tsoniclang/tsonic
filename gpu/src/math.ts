type Numeric = int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64 | float16 | bfloat16 | float32 | float64;

export function abs<T extends Numeric>(x: T): T {
    if (x === 0) return 0;
    return x < 0 ? 0 - x : x;
}

export function min<T extends Numeric>(x: T, y: T): T {
    return y !== y || y < x ? y : x;
}

export function max<T extends Numeric>(x: T, y: T): T {
    return y !== y || y > x ? y : x;
}

declare function sqrtSingle(x: float32): float32;
declare function sqrtDouble(x: float64): float64;
export function sqrt(x: float16): float16 { return float16(sqrtSingle(float32(x))); }
export function sqrt(x: bfloat16): bfloat16 { return bfloat16(sqrtSingle(float32(x))); }
export function sqrt(x: float32): float32 { return sqrtSingle(x); }
export function sqrt(x: float64): float64 { return sqrtDouble(x); }

declare function rsqrtSingle(x: float32): float32;
declare function rsqrtDouble(x: float64): float64;
export function rsqrt(x: float16): float16 { return float16(rsqrtSingle(float32(x))); }
export function rsqrt(x: bfloat16): bfloat16 { return bfloat16(rsqrtSingle(float32(x))); }
export function rsqrt(x: float32): float32 { return rsqrtSingle(x); }
export function rsqrt(x: float64): float64 { return rsqrtDouble(x); }

declare function expSingle(x: float32): float32;
declare function expDouble(x: float64): float64;
export function exp(x: float16): float16 { return float16(expSingle(float32(x))); }
export function exp(x: bfloat16): bfloat16 { return bfloat16(expSingle(float32(x))); }
export function exp(x: float32): float32 { return expSingle(x); }
export function exp(x: float64): float64 { return expDouble(x); }

declare function exp2Single(x: float32): float32;
declare function exp2Double(x: float64): float64;
export function exp2(x: float16): float16 { return float16(exp2Single(float32(x))); }
export function exp2(x: bfloat16): bfloat16 { return bfloat16(exp2Single(float32(x))); }
export function exp2(x: float32): float32 { return exp2Single(x); }
export function exp2(x: float64): float64 { return exp2Double(x); }

declare function logSingle(x: float32): float32;
declare function logDouble(x: float64): float64;
export function log(x: float16): float16 { return float16(logSingle(float32(x))); }
export function log(x: bfloat16): bfloat16 { return bfloat16(logSingle(float32(x))); }
export function log(x: float32): float32 { return logSingle(x); }
export function log(x: float64): float64 { return logDouble(x); }

declare function log2Single(x: float32): float32;
declare function log2Double(x: float64): float64;
export function log2(x: float16): float16 { return float16(log2Single(float32(x))); }
export function log2(x: bfloat16): bfloat16 { return bfloat16(log2Single(float32(x))); }
export function log2(x: float32): float32 { return log2Single(x); }
export function log2(x: float64): float64 { return log2Double(x); }

declare function log10Single(x: float32): float32;
declare function log10Double(x: float64): float64;
export function log10(x: float16): float16 { return float16(log10Single(float32(x))); }
export function log10(x: bfloat16): bfloat16 { return bfloat16(log10Single(float32(x))); }
export function log10(x: float32): float32 { return log10Single(x); }
export function log10(x: float64): float64 { return log10Double(x); }

declare function sinSingle(x: float32): float32;
declare function sinDouble(x: float64): float64;
export function sin(x: float16): float16 { return float16(sinSingle(float32(x))); }
export function sin(x: bfloat16): bfloat16 { return bfloat16(sinSingle(float32(x))); }
export function sin(x: float32): float32 { return sinSingle(x); }
export function sin(x: float64): float64 { return sinDouble(x); }

declare function cosSingle(x: float32): float32;
declare function cosDouble(x: float64): float64;
export function cos(x: float16): float16 { return float16(cosSingle(float32(x))); }
export function cos(x: bfloat16): bfloat16 { return bfloat16(cosSingle(float32(x))); }
export function cos(x: float32): float32 { return cosSingle(x); }
export function cos(x: float64): float64 { return cosDouble(x); }

declare function tanhSingle(x: float32): float32;
declare function tanhDouble(x: float64): float64;
export function tanh(x: float16): float16 { return float16(tanhSingle(float32(x))); }
export function tanh(x: bfloat16): bfloat16 { return bfloat16(tanhSingle(float32(x))); }
export function tanh(x: float32): float32 { return tanhSingle(x); }
export function tanh(x: float64): float64 { return tanhDouble(x); }

declare function powSingle(x: float32, y: float32): float32;
declare function powDouble(x: float64, y: float64): float64;
export function pow(x: float16, y: float16): float16 { return float16(powSingle(float32(x), float32(y))); }
export function pow(x: bfloat16, y: bfloat16): bfloat16 { return bfloat16(powSingle(float32(x), float32(y))); }
export function pow(x: float32, y: float32): float32 { return powSingle(x, y); }
export function pow(x: float64, y: float64): float64 { return powDouble(x, y); }

declare function fmaSingle(x: float32, y: float32, z: float32): float32;
declare function fmaDouble(x: float64, y: float64, z: float64): float64;
export function fma(x: float16, y: float16, z: float16): float16 { return float16(fmaSingle(float32(x), float32(y), float32(z))); }
export function fma(x: bfloat16, y: bfloat16, z: bfloat16): bfloat16 { return bfloat16(fmaSingle(float32(x), float32(y), float32(z))); }
export function fma(x: float32, y: float32, z: float32): float32 { return fmaSingle(x, y, z); }
export function fma(x: float64, y: float64, z: float64): float64 { return fmaDouble(x, y, z); }

declare function floorSingle(x: float32): float32;
declare function floorDouble(x: float64): float64;
export function floor(x: float16): float16 { return float16(floorSingle(float32(x))); }
export function floor(x: bfloat16): bfloat16 { return bfloat16(floorSingle(float32(x))); }
export function floor(x: float32): float32 { return floorSingle(x); }
export function floor(x: float64): float64 { return floorDouble(x); }

declare function ceilSingle(x: float32): float32;
declare function ceilDouble(x: float64): float64;
export function ceil(x: float16): float16 { return float16(ceilSingle(float32(x))); }
export function ceil(x: bfloat16): bfloat16 { return bfloat16(ceilSingle(float32(x))); }
export function ceil(x: float32): float32 { return ceilSingle(x); }
export function ceil(x: float64): float64 { return ceilDouble(x); }

declare function truncSingle(x: float32): float32;
declare function truncDouble(x: float64): float64;
export function trunc(x: float16): float16 { return float16(truncSingle(float32(x))); }
export function trunc(x: bfloat16): bfloat16 { return bfloat16(truncSingle(float32(x))); }
export function trunc(x: float32): float32 { return truncSingle(x); }
export function trunc(x: float64): float64 { return truncDouble(x); }
