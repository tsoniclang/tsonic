import {
    sqrtSingle as sqrtSingleHost,
    rsqrtSingle as rsqrtSingleHost,
    expSingle as expSingleHost,
    exp2Single as exp2SingleHost,
    logSingle as logSingleHost,
    log2Single as log2SingleHost,
    log10Single as log10SingleHost,
    sinSingle as sinSingleHost,
    cosSingle as cosSingleHost,
    tanhSingle as tanhSingleHost,
    powSingle as powSingleHost,
    fmaSingle as fmaSingleHost,
    floorSingle as floorSingleHost,
    ceilSingle as ceilSingleHost,
    truncSingle as truncSingleHost,
} from "./scalar-host.js";

export {
    sqrtDouble,
    rsqrtDouble,
    expDouble,
    exp2Double,
    logDouble,
    log2Double,
    log10Double,
    sinDouble,
    cosDouble,
    tanhDouble,
    powDouble,
    fmaDouble,
    floorDouble,
    ceilDouble,
    truncDouble,
} from "./scalar-host.js";

export function sqrtSingle(x: float32): float32 {
    return float32(sqrtSingleHost(float64(x)));
}

export function rsqrtSingle(x: float32): float32 {
    return float32(rsqrtSingleHost(float64(x)));
}

export function expSingle(x: float32): float32 {
    return float32(expSingleHost(float64(x)));
}

export function exp2Single(x: float32): float32 {
    return float32(exp2SingleHost(float64(x)));
}

export function logSingle(x: float32): float32 {
    return float32(logSingleHost(float64(x)));
}

export function log2Single(x: float32): float32 {
    return float32(log2SingleHost(float64(x)));
}

export function log10Single(x: float32): float32 {
    return float32(log10SingleHost(float64(x)));
}

export function sinSingle(x: float32): float32 {
    return float32(sinSingleHost(float64(x)));
}

export function cosSingle(x: float32): float32 {
    return float32(cosSingleHost(float64(x)));
}

export function tanhSingle(x: float32): float32 {
    return float32(tanhSingleHost(float64(x)));
}

export function powSingle(x: float32, y: float32): float32 {
    return float32(powSingleHost(float64(x), float64(y)));
}

export function fmaSingle(x: float32, y: float32, z: float32): float32 {
    return float32(fmaSingleHost(float64(x), float64(y), float64(z)));
}

export function floorSingle(x: float32): float32 {
    return float32(floorSingleHost(float64(x)));
}

export function ceilSingle(x: float32): float32 {
    return float32(ceilSingleHost(float64(x)));
}

export function truncSingle(x: float32): float32 {
    return float32(truncSingleHost(float64(x)));
}
