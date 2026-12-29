import std.math as math
from std.sys import is_nvidia_gpu


def sqrtSingle(x: Float32) -> Float32:
    return math.sqrt(x)


def sqrtDouble(x: Float64) -> Float64:
    return math.sqrt(x)


def rsqrtSingle(x: Float32) -> Float32:
    return math.rsqrt(x)


def rsqrtDouble(x: Float64) -> Float64:
    return math.rsqrt(x)


def expSingle(x: Float32) -> Float32:
    return math.exp(x)


def expDouble(x: Float64) -> Float64:
    return math.exp(x)


def exp2Single(x: Float32) -> Float32:
    return math.exp2(x)


def exp2Double(x: Float64) -> Float64:
    return math.exp2(x)


def logSingle(x: Float32) -> Float32:
    return math.log(x)


def logDouble(x: Float64) -> Float64:
    return math.log(x)


def log2Single(x: Float32) -> Float32:
    return math.log2(x)


def log2Double(x: Float64) -> Float64:
    return math.log2(x)


def log10Single(x: Float32) -> Float32:
    return math.log10(x)


def log10Double(x: Float64) -> Float64:
    return math.log10(x)


def sinSingle(x: Float32) -> Float32:
    return math.sin(x)


def sinDouble(x: Float64) -> Float64:
    return math.sin(x)


def cosSingle(x: Float32) -> Float32:
    return math.cos(x)


def cosDouble(x: Float64) -> Float64:
    return math.cos(x)


def tanhSingle(x: Float32) -> Float32:
    comptime if is_nvidia_gpu():
        # The PTX tanh instruction requires sm_75.
        if x == 0:
            return x
        var m = math.expm1(-2 * abs(x))
        return (m if x < 0 else -m) / (2 + m)
    else:
        return math.tanh(x)


def tanhDouble(x: Float64) -> Float64:
    return math.tanh(x)


def powSingle(x: Float32, y: Float32) -> Float32:
    return math.pow(x, y)


def powDouble(x: Float64, y: Float64) -> Float64:
    return math.pow(x, y)


def fmaSingle(x: Float32, y: Float32, z: Float32) -> Float32:
    return math.fma(x, y, z)


def fmaDouble(x: Float64, y: Float64, z: Float64) -> Float64:
    return math.fma(x, y, z)


def floorSingle(x: Float32) -> Float32:
    return math.floor(x)


def floorDouble(x: Float64) -> Float64:
    return math.floor(x)


def ceilSingle(x: Float32) -> Float32:
    return math.ceil(x)


def ceilDouble(x: Float64) -> Float64:
    return math.ceil(x)


def truncSingle(x: Float32) -> Float32:
    return math.trunc(x)


def truncDouble(x: Float64) -> Float64:
    return math.trunc(x)
