import { unsafe } from "lang:unsafe";
import {
    sqrt as scalarSqrt,
    cbrt as scalarCbrt,
    exp as scalarExp,
    log as scalarLog,
    log2 as scalarLog2,
    log10 as scalarLog10,
    sin as scalarSin,
    cos as scalarCos,
    tan as scalarTan,
    asin as scalarAsin,
    acos as scalarAcos,
    atan as scalarAtan,
    atan2 as scalarAtan2,
    sinh as scalarSinh,
    cosh as scalarCosh,
    tanh as scalarTanh,
    acosh as scalarAcosh,
    asinh as scalarAsinh,
    atanh as scalarAtanh,
    expm1 as scalarExpm1,
    log1p as scalarLog1p,
} from "std.math";

export function sqrt(x: float64): float64 {
    return unsafe(() => scalarSqrt(x));
}
export function cbrt(x: float64): float64 {
    return unsafe(() => scalarCbrt(x));
}
export function exp(x: float64): float64 {
    return unsafe(() => scalarExp(x));
}
export function log(x: float64): float64 {
    return unsafe(() => scalarLog(x));
}
export function log2(x: float64): float64 {
    return unsafe(() => scalarLog2(x));
}
export function log10(x: float64): float64 {
    return unsafe(() => scalarLog10(x));
}
export function sin(x: float64): float64 {
    return unsafe(() => scalarSin(x));
}
export function cos(x: float64): float64 {
    return unsafe(() => scalarCos(x));
}
export function tan(x: float64): float64 {
    return unsafe(() => scalarTan(x));
}
export function asin(x: float64): float64 {
    return unsafe(() => scalarAsin(x));
}
export function acos(x: float64): float64 {
    return unsafe(() => scalarAcos(x));
}
export function atan(x: float64): float64 {
    return unsafe(() => scalarAtan(x));
}
export function atan2(y: float64, x: float64): float64 {
    return unsafe(() => scalarAtan2(y, x));
}
export function sinh(x: float64): float64 {
    return unsafe(() => scalarSinh(x));
}
export function cosh(x: float64): float64 {
    return unsafe(() => scalarCosh(x));
}
export function tanh(x: float64): float64 {
    return unsafe(() => scalarTanh(x));
}
export function acosh(x: float64): float64 {
    return unsafe(() => scalarAcosh(x));
}
export function asinh(x: float64): float64 {
    return unsafe(() => scalarAsinh(x));
}
export function atanh(x: float64): float64 {
    return unsafe(() => scalarAtanh(x));
}
export function expm1(x: float64): float64 {
    return unsafe(() => scalarExpm1(x));
}
export function log1p(x: float64): float64 {
    return unsafe(() => scalarLog1p(x));
}
