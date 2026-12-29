import { attr, native } from "lang:attributes";
import {
    sqrtSingle as nativeSqrtSingle,
    sqrtDouble as nativeSqrtDouble,
    rsqrtSingle as nativeRsqrtSingle,
    rsqrtDouble as nativeRsqrtDouble,
    expSingle as nativeExpSingle,
    expDouble as nativeExpDouble,
    exp2Single as nativeExp2Single,
    exp2Double as nativeExp2Double,
    logSingle as nativeLogSingle,
    logDouble as nativeLogDouble,
    log2Single as nativeLog2Single,
    log2Double as nativeLog2Double,
    log10Single as nativeLog10Single,
    log10Double as nativeLog10Double,
    sinSingle as nativeSinSingle,
    sinDouble as nativeSinDouble,
    cosSingle as nativeCosSingle,
    cosDouble as nativeCosDouble,
    tanhSingle as nativeTanhSingle,
    tanhDouble as nativeTanhDouble,
    powSingle as nativePowSingle,
    powDouble as nativePowDouble,
    fmaSingle as nativeFmaSingle,
    fmaDouble as nativeFmaDouble,
    floorSingle as nativeFloorSingle,
    floorDouble as nativeFloorDouble,
    ceilSingle as nativeCeilSingle,
    ceilDouble as nativeCeilDouble,
    truncSingle as nativeTruncSingle,
    truncDouble as nativeTruncDouble,
} from "./math.mojo";

attr(
    native({
        binds: nativeSqrtSingle,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function sqrtSingle(x: float32): float32;

attr(
    native({
        binds: nativeSqrtDouble,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function sqrtDouble(x: float64): float64;

attr(
    native({
        binds: nativeRsqrtSingle,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function rsqrtSingle(x: float32): float32;

attr(
    native({
        binds: nativeRsqrtDouble,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function rsqrtDouble(x: float64): float64;

attr(
    native({ binds: nativeExpSingle, device: true, thread: "any", requires: "nothing", fails: false, reenters: false }),
);
export declare function expSingle(x: float32): float32;

attr(
    native({ binds: nativeExpDouble, device: true, thread: "any", requires: "nothing", fails: false, reenters: false }),
);
export declare function expDouble(x: float64): float64;

attr(
    native({
        binds: nativeExp2Single,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function exp2Single(x: float32): float32;

attr(
    native({
        binds: nativeExp2Double,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function exp2Double(x: float64): float64;

attr(
    native({ binds: nativeLogSingle, device: true, thread: "any", requires: "nothing", fails: false, reenters: false }),
);
export declare function logSingle(x: float32): float32;

attr(
    native({ binds: nativeLogDouble, device: true, thread: "any", requires: "nothing", fails: false, reenters: false }),
);
export declare function logDouble(x: float64): float64;

attr(
    native({
        binds: nativeLog2Single,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function log2Single(x: float32): float32;

attr(
    native({
        binds: nativeLog2Double,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function log2Double(x: float64): float64;

attr(
    native({
        binds: nativeLog10Single,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function log10Single(x: float32): float32;

attr(
    native({
        binds: nativeLog10Double,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function log10Double(x: float64): float64;

attr(
    native({ binds: nativeSinSingle, device: true, thread: "any", requires: "nothing", fails: false, reenters: false }),
);
export declare function sinSingle(x: float32): float32;

attr(
    native({ binds: nativeSinDouble, device: true, thread: "any", requires: "nothing", fails: false, reenters: false }),
);
export declare function sinDouble(x: float64): float64;

attr(
    native({ binds: nativeCosSingle, device: true, thread: "any", requires: "nothing", fails: false, reenters: false }),
);
export declare function cosSingle(x: float32): float32;

attr(
    native({ binds: nativeCosDouble, device: true, thread: "any", requires: "nothing", fails: false, reenters: false }),
);
export declare function cosDouble(x: float64): float64;

attr(
    native({
        binds: nativeTanhSingle,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function tanhSingle(x: float32): float32;

attr(
    native({
        binds: nativeTanhDouble,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function tanhDouble(x: float64): float64;

attr(
    native({ binds: nativePowSingle, device: true, thread: "any", requires: "nothing", fails: false, reenters: false }),
);
export declare function powSingle(x: float32, y: float32): float32;

attr(
    native({ binds: nativePowDouble, device: true, thread: "any", requires: "nothing", fails: false, reenters: false }),
);
export declare function powDouble(x: float64, y: float64): float64;

attr(
    native({ binds: nativeFmaSingle, device: true, thread: "any", requires: "nothing", fails: false, reenters: false }),
);
export declare function fmaSingle(x: float32, y: float32, z: float32): float32;

attr(
    native({ binds: nativeFmaDouble, device: true, thread: "any", requires: "nothing", fails: false, reenters: false }),
);
export declare function fmaDouble(x: float64, y: float64, z: float64): float64;

attr(
    native({
        binds: nativeFloorSingle,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function floorSingle(x: float32): float32;

attr(
    native({
        binds: nativeFloorDouble,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function floorDouble(x: float64): float64;

attr(
    native({
        binds: nativeCeilSingle,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function ceilSingle(x: float32): float32;

attr(
    native({
        binds: nativeCeilDouble,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function ceilDouble(x: float64): float64;

attr(
    native({
        binds: nativeTruncSingle,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function truncSingle(x: float32): float32;

attr(
    native({
        binds: nativeTruncDouble,
        device: true,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
);
export declare function truncDouble(x: float64): float64;
