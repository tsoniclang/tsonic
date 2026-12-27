# Source literals. JavaScript reads a number as a double, also for the rounded value of a single.
from std.memory import bitcast
from tsonic_runtime.number_text import textof64


def concat(a: String, b: String) -> String:
    return String(a, b)


def decimal(value: UInt32) -> String:
    return String(value)


def binaryDigits(high: UInt32, low: UInt32, single: Bool) -> String:
    if single:
        return textof64(Float64(bitcast[DType.float32](low)))
    return textof64(bitcast[DType.float64]((UInt64(high) << 32) | UInt64(low)))


def integerDigits(high: UInt32, low: UInt32, signed: Bool) -> String:
    var bits = (UInt64(high) << 32) | UInt64(low)
    if signed:
        return String(bitcast[DType.int64](bits))
    return String(bits)
