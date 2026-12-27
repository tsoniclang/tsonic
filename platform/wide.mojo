# Whole numbers of any size: a sign and the magnitude in words of 32 bits, the lowest one first and no zero at the end.
# Zero has no words and no sign.
from std.bit import count_leading_zeros
from std.math import isfinite, trunc


struct Wide(Movable):
    var words: List[UInt32]
    var negative: Bool

    def __init__(out self, var words: List[UInt32], negative: Bool):
        while len(words) > 0 and words[len(words) - 1] == 0:
            _ = words.pop()
        self.negative = negative and len(words) > 0
        self.words = words^


def wideWord(word: UInt32) -> Wide:
    return Wide([word], False)


def wideWords(high: UInt32, low: UInt32) -> Wide:
    return Wide([low, high], False)


def truncateWide(value: Float64) -> Optional[Wide]:
    if not isfinite(value):
        return None
    var rest = trunc(abs(value))
    var shift = UInt32(0)
    # A float from 2^64 on is a whole number of at most 53 bits and a power of two.
    while rest >= 18446744073709551616.0:
        rest /= 4294967296.0
        shift += 32
    if shift > 0:
        # The last division can leave a fraction, which has at most 32 bits.
        rest *= 4294967296.0
        shift -= 32
    var high = trunc(rest / 4294967296.0)
    var low = UInt32(rest - high * 4294967296.0)
    var zeros = Int(shift // 32)
    var words = List[UInt32](capacity=zeros + 3)
    for _ in range(zeros):
        words.append(0)
    words.append(low)
    var top = trunc(high / 4294967296.0)
    words.append(UInt32(high - top * 4294967296.0))
    words.append(UInt32(top))
    return Wide(words^, value < 0)


def appendDigit(mut target: Wide, radix: UInt32, digit: UInt32):
    var carry = UInt64(digit)
    for i in range(len(target.words)):
        carry += UInt64(target.words[i]) * UInt64(radix)
        target.words[i] = UInt32(carry & 0xFFFFFFFF)
        carry >>= 32
    if carry != 0:
        target.words.append(UInt32(carry))


def compared(left: List[UInt32], right: List[UInt32]) -> Int32:
    if len(left) != len(right):
        return -1 if len(left) < len(right) else 1
    for i in range(len(left) - 1, -1, -1):
        if left[i] != right[i]:
            return -1 if left[i] < right[i] else 1
    return 0


def summed(left: List[UInt32], right: List[UInt32]) -> List[UInt32]:
    var result = List[UInt32](capacity=max(len(left), len(right)) + 1)
    var carry = UInt64(0)
    for i in range(max(len(left), len(right))):
        carry += UInt64(left[i] if i < len(left) else 0) + UInt64(right[i] if i < len(right) else 0)
        result.append(UInt32(carry & 0xFFFFFFFF))
        carry >>= 32
    result.append(UInt32(carry))
    return result^


# `left` is not smaller than `right`.
def difference(left: List[UInt32], right: List[UInt32]) -> List[UInt32]:
    var result = List[UInt32](capacity=len(left))
    var borrowed = UInt64(0)
    for i in range(len(left)):
        var part = UInt64(right[i] if i < len(right) else 0) + borrowed
        var from_ = UInt64(left[i])
        borrowed = 1 if from_ < part else 0
        result.append(UInt32((from_ + (borrowed << 32) - part) & 0xFFFFFFFF))
    return result^


def signedsum(left: Wide, right: Wide, flipped: Bool) -> Wide:
    var other = right.negative != flipped
    if left.negative == other:
        return Wide(summed(left.words, right.words), left.negative)
    if compared(left.words, right.words) >= 0:
        return Wide(difference(left.words, right.words), left.negative)
    return Wide(difference(right.words, left.words), other)


def addWide(left: Wide, right: Wide) -> Wide:
    return signedsum(left, right, False)


def subtractWide(left: Wide, right: Wide) -> Wide:
    return signedsum(left, right, True)


def multiplyWide(left: Wide, right: Wide) -> Wide:
    var result = List[UInt32](length=len(left.words) + len(right.words), fill=0)
    for i in range(len(left.words)):
        var carry = UInt64(0)
        for j in range(len(right.words)):
            carry += UInt64(left.words[i]) * UInt64(right.words[j]) + UInt64(result[i + j])
            result[i + j] = UInt32(carry & 0xFFFFFFFF)
            carry >>= 32
        result[i + len(right.words)] = UInt32(carry)
    return Wide(result^, left.negative != right.negative)


struct Divided(Movable):
    var quotient: List[UInt32]
    var remainder: List[UInt32]

    def __init__(out self, var quotient: List[UInt32], var remainder: List[UInt32]):
        self.quotient = quotient^
        self.remainder = remainder^


def dividedbyword(value: List[UInt32], by: UInt32) -> Divided:
    var quotient = List[UInt32](length=len(value), fill=0)
    var rest = UInt64(0)
    for i in range(len(value) - 1, -1, -1):
        rest = (rest << 32) | UInt64(value[i])
        quotient[i] = UInt32(rest // UInt64(by))
        rest %= UInt64(by)
    return Divided(quotient^, [UInt32(rest)])


# Takes `factor` times `by` away from `rest` at `at`, and says whether that was too much.
def takeaway(mut rest: List[UInt32], by: List[UInt32], factor: UInt64, at: Int) -> Bool:
    var carry = UInt64(0)
    var borrowed = UInt64(0)
    for i in range(len(by) + 1):
        carry += factor * UInt64(by[i] if i < len(by) else 0)
        var part = (carry & 0xFFFFFFFF) + borrowed
        carry >>= 32
        var from_ = UInt64(rest[at + i])
        borrowed = 1 if from_ < part else 0
        rest[at + i] = UInt32((from_ + (borrowed << 32) - part) & 0xFFFFFFFF)
    return borrowed != 0


def giveback(mut rest: List[UInt32], by: List[UInt32], at: Int):
    var carry = UInt64(0)
    for i in range(len(by)):
        carry += UInt64(rest[at + i]) + UInt64(by[i])
        rest[at + i] = UInt32(carry & 0xFFFFFFFF)
        carry >>= 32
    rest[at + len(by)] = UInt32((UInt64(rest[at + len(by)]) + carry) & 0xFFFFFFFF)


# Knuth, volume 2, 4.3.1, algorithm D. `by` has at least two words, and its highest one is not zero.
def dividedbywords(value: List[UInt32], by: List[UInt32]) -> Divided:
    var shift = UInt32(count_leading_zeros(by[len(by) - 1]))
    # The shift is below one word. Keep the extra carry of the dividend, drop the zero carry of the divisor.
    var divisor = shiftedleft(by, shift)
    _ = divisor.pop()
    var rest = shiftedleft(value, shift)
    var count = len(divisor)
    var first = UInt64(divisor[count - 1])
    var second = UInt64(divisor[count - 2])
    var quotient = List[UInt32](length=len(rest) - count, fill=0)
    for at in range(len(rest) - count - 1, -1, -1):
        var top = (UInt64(rest[at + count]) << 32) | UInt64(rest[at + count - 1])
        var guess = top // first
        var left = top % first
        while guess > 0xFFFFFFFF or guess * second > ((left << 32) | UInt64(rest[at + count - 2])):
            guess -= 1
            left += first
            if left > 0xFFFFFFFF:
                break
        if takeaway(rest, divisor, guess, at):
            guess -= 1
            giveback(rest, divisor, at)
        quotient[at] = UInt32(guess)
    return Divided(quotient^, shiftedright(rest, shift))


def divided(value: Wide, by: Wide) raises -> Divided:
    if len(by.words) == 0:
        raise Error("Division by zero")
    if compared(value.words, by.words) < 0:
        return Divided([], value.words.copy())
    if len(by.words) == 1:
        return dividedbyword(value.words, by.words[0])
    return dividedbywords(value.words, by.words)


def quotientWide(left: Wide, right: Wide) raises -> Wide:
    var parts = divided(left, right)
    return Wide(parts.quotient.copy(), left.negative != right.negative)


def remainderWide(left: Wide, right: Wide) raises -> Wide:
    var parts = divided(left, right)
    return Wide(parts.remainder.copy(), left.negative)


# The two's complement in `count` words.
def complement(value: Wide, count: Int) -> List[UInt32]:
    var result = List[UInt32](capacity=count)
    var carry = UInt64(1)
    for i in range(count):
        var word = value.words[i] if i < len(value.words) else UInt32(0)
        if value.negative:
            carry += UInt64(~word)
            word = UInt32(carry & 0xFFFFFFFF)
            carry >>= 32
        result.append(word)
    return result^


# The number of which `words` is the two's complement.
def fromcomplement(var words: List[UInt32]) -> Wide:
    if len(words) == 0 or words[len(words) - 1] >> 31 == 0:
        return Wide(words^, False)
    var count = len(words)
    return Wide(complement(Wide(words^, True), count), True)


def bitwise[operation: Int](left: Wide, right: Wide) -> Wide:
    var count = max(len(left.words), len(right.words)) + 1
    var result = complement(left, count)
    var other = complement(right, count)
    for i in range(count):
        comptime if operation == 0:
            result[i] &= other[i]
        elif operation == 1:
            result[i] |= other[i]
        else:
            result[i] ^= other[i]
    return fromcomplement(result^)


def andWide(left: Wide, right: Wide) -> Wide:
    return bitwise[0](left, right)


def orWide(left: Wide, right: Wide) -> Wide:
    return bitwise[1](left, right)


def xorWide(left: Wide, right: Wide) -> Wide:
    return bitwise[2](left, right)


def negateWide(value: Wide) -> Wide:
    return Wide(value.words.copy(), not value.negative)


def invertWide(value: Wide) -> Wide:
    return subtractWide(negateWide(value), wideWord(1))


def shiftedleft(value: List[UInt32], count: UInt32) -> List[UInt32]:
    var zeros = Int(count // 32)
    var result = List[UInt32](capacity=zeros + len(value) + 1)
    result.resize(zeros, UInt32(0))
    var bits = count % 32
    var carry = UInt32(0)
    for i in range(len(value)):
        result.append((value[i] << bits) | carry)
        carry = UInt32(0) if bits == 0 else value[i] >> (32 - bits)
    result.append(carry)
    return result^


def shiftedright(value: List[UInt32], count: UInt32) -> List[UInt32]:
    var start = Int(count // 32)
    var result = List[UInt32](capacity=max(len(value) - start, 0))
    var bits = count % 32
    for i in range(start, len(value)):
        var above = value[i + 1] if i + 1 < len(value) else UInt32(0)
        result.append((value[i] >> bits) | (UInt32(0) if bits == 0 else above << (32 - bits)))
    return result^


def shiftLeftWide(value: Wide, count: UInt32) -> Wide:
    return Wide(shiftedleft(value.words, count), value.negative)


# Toward minus infinity, as an arithmetic shift.
def shiftRightWide(value: Wide, count: UInt32) -> Wide:
    if not value.negative:
        return Wide(shiftedright(value.words, count), False)
    var before = subtractWide(negateWide(value), wideWord(1))
    return invertWide(Wide(shiftedright(before.words, count), False))


def unsignedWide(value: Wide, width: UInt32) -> Wide:
    var words = complement(value, Int((width + 31) // 32))
    if width % 32 != 0:
        words[len(words) - 1] &= (UInt32(1) << (width % 32)) - 1
    return Wide(words^, False)


def signedWide(value: Wide, width: UInt32) -> Wide:
    var low = unsignedWide(value, width)
    if width == 0 or wideLength(low) < width:
        return low^
    return subtractWide(low, shiftLeftWide(wideWord(1), width))


def compareWide(left: Wide, right: Wide) -> Int32:
    if left.negative != right.negative:
        return -1 if left.negative else 1
    var order = compared(left.words, right.words)
    return -order if left.negative else order


# The number of bits of the magnitude.
def wideLength(value: Wide) -> UInt32:
    if len(value.words) == 0:
        return 0
    return UInt32(len(value.words) * 32 - Int(count_leading_zeros(value.words[len(value.words) - 1])))


def lowWord(value: Wide) -> UInt32:
    return complement(value, 1)[0]


def highWord(value: Wide) -> UInt32:
    return complement(value, 2)[1]
