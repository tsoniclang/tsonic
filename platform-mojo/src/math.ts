import {
    sqrt as mojoSqrt, cbrt as mojoCbrt, exp as mojoExp, log as mojoLog,
    log2 as mojoLog2, log10 as mojoLog10, sin as mojoSin, cos as mojoCos,
    tan as mojoTan, asin as mojoAsin, acos as mojoAcos, atan as mojoAtan,
    atan2 as mojoAtan2, sinh as mojoSinh, cosh as mojoCosh, tanh as mojoTanh,
    acosh as mojoAcosh, asinh as mojoAsinh, atanh as mojoAtanh, expm1 as mojoExpm1,
    log1p as mojoLog1p
} from "std.math";

export function sqrt(x: float64): float64 { return mojoSqrt(x); }
export function cbrt(x: float64): float64 { return mojoCbrt(x); }
export function exp(x: float64): float64 { return mojoExp(x); }
export function log(x: float64): float64 { return mojoLog(x); }
export function log2(x: float64): float64 { return mojoLog2(x); }
export function log10(x: float64): float64 { return mojoLog10(x); }
export function sin(x: float64): float64 { return mojoSin(x); }
export function cos(x: float64): float64 { return mojoCos(x); }
export function tan(x: float64): float64 { return mojoTan(x); }
export function asin(x: float64): float64 { return mojoAsin(x); }
export function acos(x: float64): float64 { return mojoAcos(x); }
export function atan(x: float64): float64 { return mojoAtan(x); }
export function atan2(y: float64, x: float64): float64 { return mojoAtan2(y, x); }
export function sinh(x: float64): float64 { return mojoSinh(x); }
export function cosh(x: float64): float64 { return mojoCosh(x); }
export function tanh(x: float64): float64 { return mojoTanh(x); }
export function acosh(x: float64): float64 { return mojoAcosh(x); }
export function asinh(x: float64): float64 { return mojoAsinh(x); }
export function atanh(x: float64): float64 { return mojoAtanh(x); }
export function expm1(x: float64): float64 { return mojoExpm1(x); }
export function log1p(x: float64): float64 { return mojoLog1p(x); }
