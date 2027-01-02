# Arithmetic whose result or failure differs from the operators of Mojo. Without a failure, `+ - *` and the operators on bits
# need nothing from here: they wrap in Mojo as well.

from std.bit import count_leading_zeros
from std.memory import bitcast
from std.math import copysign, fma, trunc
from std.sys import is_gpu
from std.sys.info import bit_width_of
from std.utils.numerics import inf, nan

from .fault import Failure, conversion, divisor, overflow, shiftrange


trait Number(ImplicitlyCopyable, Deinitable):
    """What a parameter that stands for numbers can do in the body of a generic function. The operators of `SIMD` wrap."""

    def __add__(self, other: Self) -> Self:
        ...

    def __sub__(self, other: Self) -> Self:
        ...

    def __mul__(self, other: Self) -> Self:
        ...

    def __neg__(self) -> Self:
        ...

    def __eq__(self, other: Self) -> Bool:
        ...

    def __ne__(self, other: Self) -> Bool:
        ...

    def __lt__(self, other: Self) -> Bool:
        ...

    def __le__(self, other: Self) -> Bool:
        ...

    def __gt__(self, other: Self) -> Bool:
        ...

    def __ge__(self, other: Self) -> Bool:
        ...


__extension SIMD(Number):
    pass


comptime nan32: Float32 = nan[DType.float32]()
comptime nan64: Float64 = nan[DType.float64]()
comptime infinity32: Float32 = inf[DType.float32]()
comptime infinity64: Float64 = inf[DType.float64]()


@always_inline
def magnitude[D: DType](value: Scalar[D]) -> Scalar[unsigned[D]()]:
    """The distance from zero. The smallest number has one too, because the type of the result has no sign."""
    var bits = value.cast[unsigned[D]()]()
    return 0 - bits if value < 0 else bits


def unsigned[D: DType]() -> DType:
    if D == DType.int8:
        return DType.uint8
    if D == DType.int16:
        return DType.uint16
    if D == DType.int32:
        return DType.uint32
    if D == DType.int64:
        return DType.uint64
    if D == DType.int128:
        return DType.uint128
    return D


@always_inline
def quotient[D: DType](left: Scalar[D], right: Scalar[D]) -> Scalar[D]:
    """Rounds toward zero. The divisor is not zero. The smallest number divided by -1 is itself."""
    comptime if D.is_unsigned():
        return left // right
    else:
        var whole = (magnitude(left) // magnitude(right)).cast[D]()
        return 0 - whole if (left < 0) != (right < 0) else whole


@always_inline
def remainder[D: DType](left: Scalar[D], right: Scalar[D]) -> Scalar[D]:
    """Has the sign of the left operand. The divisor is not zero."""
    comptime if D.is_unsigned():
        return left % right
    else:
        var rest = (magnitude(left) % magnitude(right)).cast[D]()
        return 0 - rest if left < 0 else rest


@always_inline
def divide[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    if right == 0:
        raise divisor(place)
    return quotient(left, right)


@always_inline
def modulo[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    if right == 0:
        raise divisor(place)
    return remainder(left, right)


def _binary_remainder[U: DType, fraction: Int, exponent: Int, D: DType](left: Scalar[D], right: Scalar[D]) -> Scalar[D]:
    # Modulo with truncation keeps the dividend sign. Work on integers so a device
    # that flushes subnormals still sees the divisor and can return a tiny remainder.
    comptime sign = Scalar[U](1) << Scalar[U](fraction + exponent)
    comptime hidden = Scalar[U](1) << Scalar[U](fraction)
    comptime infinity = sign - hidden
    var bits = bitcast[U](left)
    var x = bits & (sign - 1)
    var y = bitcast[U](right) & (sign - 1)
    if x >= infinity or y > infinity or y == 0:
        return bitcast[D](infinity | (hidden >> 1))
    if x < y:
        return left
    var power = max(Int(y >> Scalar[U](fraction)), 1)
    var steps = max(Int(x >> Scalar[U](fraction)), 1) - power
    var divisor = (y & (hidden - 1)) | min(y & ~(hidden - 1), hidden)
    var rest = ((x & (hidden - 1)) | min(x & ~(hidden - 1), hidden)) % divisor
    while steps > 0:
        var shift = min(steps, bit_width_of[U]() - fraction - 1)
        rest = (rest << Scalar[U](shift)) % divisor
        steps -= shift
    if rest == 0:
        return bitcast[D](bits & sign)
    var normalize = min(power - 1, Int(count_leading_zeros(rest)) - exponent)
    var encoded = (Scalar[U](power - normalize - 1) << Scalar[U](fraction)) + (rest << Scalar[U](normalize))
    return bitcast[D]((bits & sign) | encoded)


@always_inline
def remainder32(left: Float32, right: Float32) -> Float32:
    return _binary_remainder[.uint32, 23, 8](left, right)


@always_inline
def remainder64(left: Float64, right: Float64) -> Float64:
    comptime if not is_gpu():
        var a = abs(left)
        var b = abs(right)
        if a < b:
            return left
        # The quotient can round to the next integer, but cannot skip
        # an integer below 2^53. One fused subtraction detects that case.
        if b != 0 and a < infinity64:
            var q = a / b
            if q < 9007199254740992.0:
                var rest = fma(-trunc(q), b, a)
                return copysign(rest + b if rest < 0 else rest, left)
    return _binary_remainder[.uint64, 52, 11](left, right)


# With `checked(...)`: the exact result, or a failure.


# The host turns a failed calculation into a Failure. A device records its
# position in the launch and continues with the zero stored here.
struct Calculated[D: DType](ImplicitlyCopyable):
    var value: Scalar[Self.D]
    var failed: Bool

    @always_inline
    def __init__(out self, value: Scalar[Self.D], failed: Bool):
        self.value = 0 if failed else value
        self.failed = failed

    @always_inline
    def checked(self, place: StaticString) raises Failure -> Scalar[Self.D]:
        if self.failed:
            raise overflow(place)
        return self.value


@always_inline
def tryplus[D: DType](left: Scalar[D], right: Scalar[D]) -> Calculated[D]:
    var sum = left + right
    comptime if D.is_unsigned():
        return Calculated[D](sum, sum < left)
    else:
        return Calculated[D](sum, ((left ^ sum) & (right ^ sum)) < 0)


@always_inline
def plus[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    return tryplus(left, right).checked(place)


@always_inline
def tryminus[D: DType](left: Scalar[D], right: Scalar[D]) -> Calculated[D]:
    var difference = left - right
    comptime if D.is_unsigned():
        return Calculated[D](difference, left < right)
    else:
        return Calculated[D](difference, ((left ^ right) & (left ^ difference)) < 0)


@always_inline
def minus[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    return tryminus(left, right).checked(place)


@always_inline
def trytimes[D: DType](left: Scalar[D], right: Scalar[D]) -> Calculated[D]:
    comptime if bit_width_of[D]() == 128 or (is_gpu() and bit_width_of[D]() == 64):
        # Bound the magnitude before multiplying. A negative result has
        # one extra unit of range, including the most negative integer.
        var limit = Scalar[D].max.cast[unsigned[D]()]()
        comptime if not D.is_unsigned():
            if (left < 0) != (right < 0):
                limit += 1
        var divisor = magnitude(right)
        if divisor != 0 and magnitude(left) > limit // divisor:
            return Calculated[D](0, True)
        return Calculated[D](left * right, False)
    else:
        comptime Upper = DType.uint128 if D.is_unsigned() else DType.int128
        comptime Lower = DType.uint64 if D.is_unsigned() else DType.int64
        comptime Wide = Upper if bit_width_of[D]() == 64 else Lower
        var product = left.cast[Wide]() * right.cast[Wide]()
        var result = product.cast[D]()
        return Calculated[D](result, result.cast[Wide]() != product)


@always_inline
def times[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    return trytimes(left, right).checked(place)


def power[D: DType](base: Scalar[D], exponent: UInt32) -> Scalar[D]:
    """Wraps. There are at most two products for each bit of the exponent."""
    var result = Scalar[D](1)
    var factor = base
    var rest = exponent
    while rest != 0:
        if rest & 1 != 0:
            result *= factor
        rest >>= 1
        factor *= factor
    return result


def trypower[D: DType](base: Scalar[D], exponent: UInt32) -> Calculated[D]:
    var result = Scalar[D](1)
    var factor = base
    var rest = exponent
    while rest != 0:
        if rest & 1 != 0:
            var product = trytimes(result, factor)
            if product.failed:
                return product
            result = product.value
        rest >>= 1
        # A square that is still needed is not bigger than the result.
        if rest != 0:
            var square = trytimes(factor, factor)
            if square.failed:
                return square
            factor = square.value
    return Calculated[D](result, False)


def powerchecked[D: DType](base: Scalar[D], exponent: UInt32, place: StaticString) raises Failure -> Scalar[D]:
    return trypower(base, exponent).checked(place)


@always_inline
def trynegative[D: DType](value: Scalar[D]) -> Calculated[D]:
    return tryminus(Scalar[D](0), value)


@always_inline
def negative[D: DType](value: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    return trynegative(value).checked(place)


@always_inline
def dividechecked[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    if right == 0:
        raise divisor(place)
    comptime if not D.is_unsigned():
        if right == -1 and left == Scalar[D].min:
            raise overflow(place)
    return quotient(left, right)


# The count of a shift is always a uint32.


@always_inline
def tryleft[D: DType](value: Scalar[D], count: UInt32) -> Calculated[D]:
    if count >= UInt32(bit_width_of[D]()):
        return Calculated[D](0, True)
    return Calculated[D](value << count.cast[D](), False)


@always_inline
def left[D: DType](value: Scalar[D], count: UInt32, place: StaticString) raises Failure -> Scalar[D]:
    var result = tryleft(value, count)
    if result.failed:
        raise shiftrange(place)
    return result.value


@always_inline
def tryright[D: DType](value: Scalar[D], count: UInt32) -> Calculated[D]:
    if count >= UInt32(bit_width_of[D]()):
        return Calculated[D](0, True)
    return Calculated[D](value >> count.cast[D](), False)


@always_inline
def trylogical[D: DType](value: Scalar[D], count: UInt32) -> Calculated[D]:
    var result = tryright(value.cast[unsigned[D]()](), count)
    return Calculated[D](result.value.cast[D](), result.failed)


@always_inline
def right[D: DType](value: Scalar[D], count: UInt32, place: StaticString) raises Failure -> Scalar[D]:
    var result = tryright(value, count)
    if result.failed:
        raise shiftrange(place)
    return result.value


@always_inline
def tryleftchecked[D: DType](value: Scalar[D], count: UInt32) -> Calculated[D]:
    var result = tryleft(value, count)
    if result.failed:
        return result
    return Calculated[D](result.value, result.value >> count.cast[D]() != value)


@always_inline
def leftchecked[D: DType](value: Scalar[D], count: UInt32, place: StaticString) raises Failure -> Scalar[D]:
    var result = tryleftchecked(value, count)
    if result.failed and count >= UInt32(bit_width_of[D]()):
        raise shiftrange(place)
    return result.checked(place)


# Small floating-point formats. Keep the original precision up to the final rounding step.


def halfBits(bits: UInt16) -> Float16:
    return bitcast[.float16](bits)


def bfloatBits(bits: UInt16) -> BFloat16:
    return bitcast[.bfloat16](bits)


def _rounded[D: DType](value: Scalar[D], shift: Scalar[D]) -> Scalar[D]:
    """Right shift by a nonzero count below the word width, with a single round to nearest, ties to even."""
    var half = Scalar[D](1) << (shift - 1)
    var rest = value & (2 * half - 1)
    var base = value >> shift
    return base + Scalar[D](rest > half or (rest == half and base & 1 != 0))


def _small64[fraction: Int, bias: Int](value: Float64) -> UInt16:
    var bits = bitcast[.uint64](value)
    var sign = UInt16(bits >> 48) & 0x8000
    var power = Int((bits >> 52) & 2047) - 1023 + bias
    var top = bits & 0xF_FFFF_FFFF_FFFF
    comptime infinity = UInt16((2 * bias + 1) << fraction)
    if power > 2 * bias:
        if power == 1024 + bias and top != 0:
            return sign | infinity | UInt16(1 << (fraction - 1))
        return sign | infinity
    if power < -fraction:
        return sign
    var shift = 52 - fraction + max(1 - power, 0)
    var digits = _rounded(top | (UInt64(1) << 52), UInt64(shift))
    return sign | UInt16((max(power - 1, 0) << fraction) + Int(digits))


def toHalf[D: DType](value: Scalar[D]) -> Float16:
    comptime if D == DType.float64:
        return halfBits(_small64[10, 15](Float64(value)))
    else:
        # Every integer in range and every bfloat16 are exact at this width.
        return Float16(Float32(value))


def toBfloat[D: DType](value: Scalar[D]) -> BFloat16:
    comptime if D == DType.float64:
        return bfloatBits(_small64[7, 127](Float64(value)))
    elif D.is_floating_point():
        var bits = bitcast[.uint32](Float32(value))
        if bits & 0x7FFF_FFFF > 0x7F80_0000:
            return bfloatBits(UInt16(bits >> 16) | 0x40)
        return bfloatBits(UInt16((bits + 0x7FFF + ((bits >> 16) & 1)) >> 16))
    else:
        comptime Word = Scalar[DType.uint128 if bit_width_of[D]() == 128 else DType.uint64]
        var size = Word(magnitude(value))
        if size <= 255:
            return BFloat16(Float32(value))
        var shift = Word(bit_width_of[Word.dtype]() - 8) - count_leading_zeros(size)
        var sign = UInt16(0x8000) if value < 0 else UInt16(0)
        var rounded = ((shift + 133) << 7) + _rounded(size, shift)
        return bfloatBits(sign | UInt16(rounded))


def remainder16[D: DType](left: Scalar[D], right: Scalar[D]) -> Scalar[D]:
    comptime if D == DType.float16:
        return _binary_remainder[.uint16, 10, 5](left, right)
    else:
        return _binary_remainder[.uint16, 7, 8](left, right)


@always_inline
def trynarrow[To: DType, From: DType](value: Scalar[From]) -> Calculated[To]:
    var result = value.cast[To]()
    return Calculated[To](result, result.cast[From]() != value or (result < 0) != (value < 0))


@always_inline
def narrow[To: DType, From: DType](value: Scalar[From], place: StaticString) raises Failure -> Scalar[To]:
    return trynarrow[To](value).checked(place)


@always_inline
def trywhole[To: DType, From: DType](value: Scalar[From]) -> Calculated[To]:
    """The integer without the fraction. NaN fails both comparisons."""
    comptime if From == DType.float16 or From == DType.bfloat16:
        return trywhole[To](Float32(value))
    else:
        comptime half = Scalar[From](UInt128(1) << UInt128(bit_width_of[To]() - 1))
        comptime above = half * 2 if To.is_unsigned() else half
        comptime below = Scalar[From](0) if To.is_unsigned() else -half
        var result = trunc(value)
        if not (result >= below and result < above):
            return Calculated[To](0, True)
        return Calculated[To](result.cast[To](), False)


@always_inline
def whole[To: DType, From: DType](value: Scalar[From], place: StaticString) raises Failure -> Scalar[To]:
    var result = trywhole[To](value)
    if result.failed:
        raise conversion(place)
    return result.value

def numeric_type[T: AnyType]() -> DType:
    comptime if T == Int8:
        return .int8
    elif T == Int16:
        return .int16
    elif T == Int32:
        return .int32
    elif T == Int64:
        return .int64
    elif T == Int128:
        return .int128
    elif T == UInt8:
        return .uint8
    elif T == UInt16:
        return .uint16
    elif T == UInt32:
        return .uint32
    elif T == UInt64:
        return .uint64
    elif T == UInt128:
        return .uint128
    elif T == Float16:
        return .float16
    elif T == BFloat16:
        return .bfloat16
    elif T == Float32:
        return .float32
    else:
        comptime assert T == Float64, "The operation needs a scalar number"
        return .float64
