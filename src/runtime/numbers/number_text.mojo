# Numbers as text, and back. Whole numbers as text are `digits` in `text`.

from std.math import isfinite
from std.memory import bitcast

# A shortest Float64 needs at most 17 significant digits. Leave room for the sign, point,
# leading or trailing zeros in fixed notation, or a signed exponent of up to three digits.
struct DecimalBuffer(Movable):
    var bytes: Array[UInt8, 32]
    var count: Int

    def __init__(out self):
        self.bytes = Array[UInt8, 32]()
        self.count = 0

    @always_inline
    def append(mut self, digit: UInt8):
        self.bytes[self.count] = digit
        self.count += 1

    def text(self) -> String:
        # The initialized prefix contains only ASCII digits and punctuation.
        return String(StringSpan(unsafe_from_utf8=Span(self.bytes).unsafe_subspan(offset=0, length=self.count)))


def textof32(value: Float32) -> String:
    """The shortest digits that give the same number, in the notation of part 18 of the specification."""
    return notation(String(value))


def textof64(value: Float64) -> String:
    """The same for a number of 64 bits."""
    return notation(String(value))


def notation(text: String) -> String:
    """The digits are those of Mojo. The point and the exponent are written again."""
    var bytes = text.as_bytes()
    # The formatter supplies a nonempty magnitude after any sign.
    var negative = bytes.unsafe_get(0) == 0x2D
    var at = 1 if negative else 0
    if bytes.unsafe_get(at) == 0x6E:
        return "NaN"
    if bytes.unsafe_get(at) == 0x69:
        return "-Infinity" if negative else "Infinity"
    var digits = DecimalBuffer()
    # The place of the point, counted from the first digit that is kept.
    var point = 0
    var behind = False
    while at < len(bytes) and bytes.unsafe_get(at) != 0x65:
        var byte = bytes.unsafe_get(at)
        at += 1
        if byte == 0x2E:
            behind = True
            continue
        if digits.count != 0 or byte != 0x30:
            digits.append(byte)
            point += 0 if behind else 1
        elif behind:
            point -= 1
    if at < len(bytes):
        point += exponentof(text, at + 1)
    return _render(digits^, point, negative)


def _render(var digits: DecimalBuffer, point: Int, negative: Bool) -> String:
    # A formatted magnitude has a digit before any exponent.
    while digits.count != 0 and digits.bytes.unsafe_get(digits.count - 1) == 0x30:
        digits.count -= 1
    var written = DecimalBuffer()
    if negative:
        written.append(0x2D)
    if digits.count == 0:
        written.append(0x30)
    elif point > 21 or point <= -6:
        withexponent(written, digits, point - 1)
    else:
        withoutexponent(written, digits, point)
    return written.text()


def exponentof(text: String, start: Int) -> Int:
    var bytes = text.as_bytes()
    # The exponent follows a marker and contains digits after any sign.
    var negative = bytes.unsafe_get(start) == 0x2D
    var value = 0
    for at in range(start, len(bytes)):
        var byte = bytes.unsafe_get(at)
        if byte >= 0x30 and value <= len(bytes) + 1000:
            value = value * 10 + Int(byte - 0x30)
    return -value if negative else value


def withoutexponent(mut into: DecimalBuffer, digits: DecimalBuffer, point: Int):
    if point <= 0:
        into.append(0x30)
        into.append(0x2E)
        for _ in range(-point):
            into.append(0x30)
    for i in range(digits.count):
        if i == point and point > 0:
            into.append(0x2E)
        # Only the significant prefix of the digit buffer is read.
        into.append(digits.bytes.unsafe_get(i))
    for _ in range(digits.count, point):
        into.append(0x30)


def withexponent(mut into: DecimalBuffer, digits: DecimalBuffer, exponent: Int):
    # Scientific notation has a leading digit and a counted suffix.
    into.append(digits.bytes.unsafe_get(0))
    if digits.count > 1:
        into.append(0x2E)
        for i in range(1, digits.count):
            into.append(digits.bytes.unsafe_get(i))
    into.append(0x65)
    into.append(UInt8(0x2D) if exponent < 0 else 0x2B)
    var size = abs(exponent)
    if size >= 100:
        into.append(UInt8(0x30 + size // 100))
    if size >= 10:
        into.append(UInt8(0x30 + size // 10 % 10))
    into.append(UInt8(0x30 + size % 10))


@always_inline
def isdigit(byte: UInt8) -> Bool:
    return byte >= 0x30 and byte <= 0x39


def digitsfrom(text: String, start: Int) -> Int:
    """The end of the digits that begin there."""
    var bytes = text.as_bytes()
    var at = start
    # The scan stops at the byte count before reading.
    while at < len(bytes) and isdigit(bytes.unsafe_get(at)):
        at += 1
    return at


def signedfrom(text: String, start: Int) -> Int:
    """The place behind a sign, if there is one."""
    var bytes = text.as_bytes()
    # The sign test first excludes the end position.
    var signed = start < len(bytes) and (bytes.unsafe_get(start) == 0x2D or bytes.unsafe_get(start) == 0x2B)
    return start + 1 if signed else start


def parsenumber[D: DType](text: String) -> Optional[Scalar[D]]:
    """The whole text as a number, or `None`: a sign, digits, for a float a fraction and an exponent. Also `None` if it does not fit."""
    comptime if D.is_floating_point():
        return parsefloat[D](text)
    else:
        return parsewhole[D](text)


def parsewhole[D: DType](text: String) -> Optional[Scalar[D]]:
    var bytes = text.as_bytes()
    var start = signedfrom(text, 0)
    if start == len(bytes) or digitsfrom(text, start) != len(bytes):
        return None
    # The accepted integer grammar guarantees digits after the optional sign.
    var negative = bytes.unsafe_get(0) == 0x2D
    # The largest size with this sign.
    var limit = UInt64(Scalar[D].max)
    if negative:
        limit = limit + 1 if D.is_signed() else 0
    var size: UInt64 = 0
    for at in range(start, len(bytes)):
        var digit = UInt64(bytes.unsafe_get(at) - 0x30)
        if size > (limit - min(digit, limit)) // 10 or digit > limit:
            return None
        size = size * 10 + digit
    return Scalar[D](0 - size if negative else size)


def parsefloat[D: DType](text: String) -> Optional[Scalar[D]]:
    var bytes = text.as_bytes()
    var start = signedfrom(text, 0)
    var at = digitsfrom(text, start)
    if at == start:
        return None
    # The decimal cursor tests the end before inspecting punctuation.
    if at < len(bytes) and bytes.unsafe_get(at) == 0x2E:
        var fraction = digitsfrom(text, at + 1)
        if fraction == at + 1:
            return None
        at = fraction
    if at < len(bytes) and (bytes.unsafe_get(at) | 0x20) == 0x65:
        var first = signedfrom(text, at + 1)
        var exponent = digitsfrom(text, first)
        if exponent == first:
            return None
        at = exponent
    if at != len(bytes):
        return None
    comptime if D == DType.float16 or D == DType.bfloat16:
        var bits = _positive16[D](text)
        if bits == (0x7C00 if D == DType.float16 else 0x7F80):
            return None
        return bitcast[D](UInt16(bits | (0x8000 if bytes[0] == 0x2D else 0)))
    try:
        var value = Scalar[D](atof(text))
        return value if isfinite(value) else Optional[Scalar[D]](None)
    except:
        return None


# At most nine significant binary bits times 5**134 for a bfloat16
# midpoint, and at most twelve times 5**25 for float16. Both fit here.
struct _Digits(Movable):
    var digits: Array[UInt8, 100]
    var count: Int
    var point: Int

    def __init__(out self, significand: Int, power: Int):
        """Exact decimal digits of significand * 2**power."""
        self.digits = Array[UInt8, 100]()
        self.count = 0
        self.point = 0
        self._extend(significand)
        var rest = abs(power)
        while rest > 0:
            # Each multiplier and all carries fit in 32 bits.
            var multiplier = 1
            if power < 0 and rest >= 12:
                multiplier = 244140625
                rest -= 12
            elif power >= 0 and rest >= 28:
                multiplier = 268435456
                rest -= 28
            else:
                for _ in range(rest):
                    multiplier *= 5 if power < 0 else 2
                rest = 0
            var carry = 0
            for i in range(self.count):
                var product = Int(self.digits[i]) * multiplier + carry
                self.digits[i] = UInt8(product % 10)
                carry = product // 10
            self._extend(carry)
        self.point = self.count + min(0, power)

    def _extend(mut self, value: Int):
        var carry = value
        while carry > 0:
            self.digits[self.count] = UInt8(carry % 10)
            self.count += 1
            carry //= 10

    def __init__(out self, text: String):
        """The sign and shape of the input have already been checked."""
        self.digits = Array[UInt8, 100]()
        self.count = 0
        self.point = 0
        var bytes = text.as_bytes()
        var at = signedfrom(text, 0)
        var behind = False
        while at < len(bytes):
            var byte = bytes[at]
            at += 1
            if byte == 0x2E:
                behind = True
            elif not isdigit(byte):
                self.point += exponentof(text, at)
                break
            elif self.count == 0 and byte == 0x30:
                self.point -= Int(behind)
            else:
                self.point += Int(not behind)
                if self.count < 100:
                    self.digits[self.count] = byte - 0x30
                    self.count += 1
                elif byte != 0x30:
                    self.digits[99] = 1  # nonzero tail beyond the last possible midpoint digit
        for i in range(self.count // 2):
            var j = self.count - i - 1
            var byte = self.digits[i]
            self.digits[i] = self.digits[j]
            self.digits[j] = byte

    def digit(self, n: Int) -> Int:
        return Int(self.digits[self.count - n - 1]) if n < self.count else 0

    def compare(self, other: Self) -> Int:
        if self.point != other.point:
            return self.point - other.point
        for i in range(max(self.count, other.count)):
            var diff = self.digit(i) - other.digit(i)
            if diff != 0:
                return diff
        return 0

    def nearest(self, n: Int, low: Int) -> Bool:
        """Whether the upper candidate is closer. Resolve decimal ties to even."""
        if self.digit(n) != 5:
            return self.digit(n) > 5
        for i in range(n + 1, self.count):
            if self.digit(i) != 0:
                return True
        return low % 2 != 0


def _exact[D: DType](bits: Int, upper: Bool) -> _Digits:
    """The positive value or the midpoint between it and its successor."""
    comptime fraction = 10 if D == DType.float16 else 7
    comptime bias = 15 if D == DType.float16 else 127
    var exponent = bits >> fraction
    var digits = (bits & ((1 << fraction) - 1)) + (0 if exponent == 0 else (1 << fraction))
    var power = max(exponent, 1) - bias - fraction
    if upper:
        return _Digits(2 * digits + 1, power - 1)
    return _Digits(digits, power)


def _positive16[D: DType](text: String) -> Int:
    var digits = _Digits(text)
    if digits.count == 0:
        return 0
    # Search the ordered encodings. The endpoint at infinity also handles overflow.
    var low = 0
    var high = 0x7C00 if D == DType.float16 else 0x7F80
    while low < high:
        var middle = (low + high) // 2
        var side = digits.compare(_exact[D](middle, True))
        if side > 0 or (side == 0 and middle % 2 != 0):
            low = middle + 1
        else:
            high = middle
    return low


def _shortest[D: DType](bits: Int) -> _Digits:
    var exact = _exact[D](bits, False)
    var low = _exact[D](bits - 1, True)
    var high = _exact[D](bits, True)
    var prefix = 0
    var even = bits % 2 == 0
    for n in range(1, 6):
        prefix = prefix * 10 + exact.digit(n - 1)
        var down = _Digits(prefix, 0)
        var up = _Digits(prefix + 1, 0)
        down.point += exact.point - n
        up.point += exact.point - n
        var first = down.compare(low)
        var second = up.compare(high)
        var inside = first > 0 or (first == 0 and even)
        if (second < 0 or (second == 0 and even)) and (not inside or exact.nearest(n, prefix)):
            return up^
        if inside:
            return down^
    return exact^


def textof16[D: DType](value: Scalar[D]) -> String:
    var raw = Int(bitcast[.uint16](value))
    var bits = raw & 0x7FFF
    var negative = raw >= 0x8000
    comptime infinity = 0x7C00 if D == DType.float16 else 0x7F80
    if bits == 0:
        return "-0" if negative else "0"
    if bits > infinity:
        return "NaN"
    if bits == infinity:
        return "-Infinity" if negative else "Infinity"
    var nearest = _shortest[D](bits)
    var digits = DecimalBuffer()
    for i in range(nearest.count):
        digits.append(UInt8(0x30 + nearest.digit(i)))
    return _render(digits^, nearest.point, negative)
