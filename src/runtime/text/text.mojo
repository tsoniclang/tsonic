# Texts that are made from parts.

from std.memory import unsafe_memcpy

from .fault import Failure, emptyseparator
from .unicode import casedcode, ignorablecode, lowercode, uppercode, whitespace


comptime Bytes = Pointer[UInt8, MutUnsafeAnyOrigin]


trait Piece:
    """Something that knows how many bytes its text has, and can write them."""

    def size(self) -> Int:
        ...

    def write(self, to: Bytes):
        ...


struct TextPiece[O: ImmOrigin](Piece):
    var text: StringSpan[Self.O]

    @always_inline
    def __init__(out self, text: StringSpan[Self.O]):
        self.text = text

    @always_inline
    def size(self) -> Int:
        return self.text.byte_length()

    @always_inline
    def write(self, to: Bytes):
        # The destination reserves the exact byte length of this piece.
        unsafe_memcpy(dest=to, src=self.text.unsafe_ptr(), count=self.text.byte_length())


struct DigitsPiece[D: DType](Piece):
    """An integer. The digits are found from the last one, so their number has to be known first."""

    var magnitude: Scalar[Self.D]
    var negative: Bool
    var digits: Int

    @always_inline
    def __init__(out self, magnitude: Scalar[Self.D], negative: Bool):
        self.magnitude = magnitude
        self.negative = negative
        self.digits = 1
        var rest = magnitude
        while rest >= 10:
            rest //= 10
            self.digits += 1

    @always_inline
    def size(self) -> Int:
        return self.digits + (1 if self.negative else 0)

    @always_inline
    def write(self, to: Bytes):
        var at = self.size()
        var rest = self.magnitude
        while True:
            at -= 1
            # The decimal width includes every digit and the optional sign.
            to.unsafe_offset(at)[] = UInt8(48 + rest % 10)
            rest //= 10
            if rest == 0:
                break
        if self.negative:
            to[] = 45


@always_inline
def piece[O: ImmOrigin](text: StringSpan[O]) -> TextPiece[O]:
    return TextPiece(text)


comptime DigitWord[D: DType] = DType.uint128 if D == DType.int128 or D == DType.uint128 else DType.uint64


@always_inline
def digits[D: DType](value: Scalar[D]) -> DigitsPiece[DigitWord[D]]:
    var bits = value.cast[DigitWord[D]]()
    return DigitsPiece[DigitWord[D]](0 - bits if value < 0 else bits, value < 0)


@always_inline
def truth(value: Bool) -> TextPiece[ImmStaticOrigin]:
    return TextPiece(StaticString("true") if value else StaticString("false"))


def join[*Parts: Piece](*parts: *Parts, owners: Optional[Pointer[NoneType, ImmUnsafeAnyOrigin]] = None) -> String:
    """One block of the exact size, which every part writes into. Mojo does not see the wildcard inside of a part. The one in the type of
    `owners` keeps the owners of the texts alive."""
    var total = 0
    comptime for i in range(parts.__len__()):
        total += parts[i].size()
    # Each piece fills its own interval of the exact total length.
    var text = String(unsafe_uninit_length=total)
    var to = text.unsafe_ptr_mut()
    comptime for i in range(parts.__len__()):
        parts[i].write(to)
        to = to.unsafe_offset(parts[i].size())
    return text^


# Operations on whole texts. The unit is the byte of UTF-8, whose order is that of the characters.


def jointexts(texts: Span[String, ImmUnsafeAnyOrigin], between: String) -> String:
    return between.join(texts)


def comparetexts(left: String, right: String) -> Int32:
    """-1, 0 or 1."""
    if left == right:
        return 0
    return -1 if left < right else 1


@always_inline
def containstext(text: String, part: String) -> Bool:
    return part in text


@always_inline
def startstext(text: String, part: String) -> Bool:
    return text.startswith(part)


@always_inline
def endstext(text: String, part: String) -> Bool:
    return text.endswith(part)


@always_inline
def countbytes(text: String) -> UInt32:
    return UInt32(text.byte_length())


def countcharacters(text: String) -> UInt32:
    """The bytes that begin a character."""
    var count: UInt32 = 0
    for byte in text.as_bytes():
        count += UInt32((byte & 0xC0) != 0x80)
    return count


def characterat(text: String, at: Int) -> UInt32:
    """The character whose first byte is there."""
    var bytes = text.as_bytes()
    # Valid UTF-8 supplies every continuation byte after the leading byte.
    var first = UInt32(bytes[at])
    if first < 0x80:
        return first
    var second = UInt32(bytes[at + 1]) & 0x3F
    if first < 0xE0:
        return (first & 0x1F) << 6 | second
    var third = UInt32(bytes[at + 2]) & 0x3F
    if first < 0xF0:
        return (first & 0x0F) << 12 | second << 6 | third
    return (first & 0x07) << 18 | second << 12 | third << 6 | UInt32(bytes[at + 3]) & 0x3F


@always_inline
def characterwidth(code: UInt32) -> UInt32:
    """Its number of bytes."""
    if code < 0x80:
        return 1
    if code < 0x800:
        return 2
    return 3 if code < 0x10000 else 4


def madetext(bytes: List[UInt8]) -> String:
    """A text of bytes that are UTF-8."""
    # The builder emits complete UTF-8 characters only.
    return String(StringSpan(unsafe_from_utf8=Span(bytes)))


def appendcode(mut into: List[UInt8], code: UInt32):
    """The bytes of a character."""
    if code < 0x80:
        into.append(UInt8(code))
        return
    if code < 0x800:
        into.append(UInt8(0xC0 | code >> 6))
    elif code < 0x10000:
        into.append(UInt8(0xE0 | code >> 12))
        into.append(UInt8(0x80 | code >> 6 & 0x3F))
    else:
        into.append(UInt8(0xF0 | code >> 18))
        into.append(UInt8(0x80 | code >> 12 & 0x3F))
        into.append(UInt8(0x80 | code >> 6 & 0x3F))
    into.append(UInt8(0x80 | code & 0x3F))


def characterbefore(text: String, end: UInt32) -> UInt32:
    """The first byte of the character that ends there."""
    var at = end - 1
    # Walking backward from a character boundary reaches a leading byte.
    while (text.as_bytes()[at] & 0xC0) == 0x80:
        at -= 1
    return at


def trimtext(text: String) -> String:
    """Without the white space of Unicode at both ends."""
    var start: UInt32 = 0
    var end = countbytes(text)
    while start < end:
        var code = characterat(text, Int(start))
        if not whitespace(code):
            break
        start += characterwidth(code)
    while end > start:
        var last = characterbefore(text, end)
        if not whitespace(characterat(text, Int(last))):
            break
        end = last
    # Trimming stops at character boundaries within the original text.
    return String(StringSpan(unsafe_from_utf8=text.as_bytes()[Int(start):Int(end)]))


def uppertext(text: String) -> String:
    """The full case conversion of Unicode."""
    var written = List[UInt8](capacity=text.byte_length())
    var codes = List[UInt32]()
    var at: UInt32 = 0
    while at < countbytes(text):
        var code = characterat(text, Int(at))
        at += characterwidth(code)
        if code < 0x80:
            written.append(UInt8(code - 0x20 if code >= 0x61 and code <= 0x7A else code))
            continue
        codes.clear()
        uppercode(code, codes)
        for other in codes:
            appendcode(written, other)
    return madetext(written)


def lowertext(text: String) -> String:
    """The same for lower case, with the rule for the final sigma."""
    var written = List[UInt8](capacity=text.byte_length())
    var codes = List[UInt32]()
    var at: UInt32 = 0
    while at < countbytes(text):
        var code = characterat(text, Int(at))
        var start = at
        at += characterwidth(code)
        if code < 0x80:
            written.append(UInt8(code + 0x20 if code >= 0x41 and code <= 0x5A else code))
            continue
        if code == 0x3A3:
            appendcode(written, UInt32(0x3C2) if finalsigma(text, start, at) else 0x3C3)
            continue
        codes.clear()
        lowercode(code, codes)
        for other in codes:
            appendcode(written, other)
    return madetext(written)


def finalsigma(text: String, start: UInt32, end: UInt32) -> Bool:
    """Whether a letter is before the sigma, and none behind it. Characters that do not count for the case are passed over."""
    var before = False
    var at = start
    while at > 0 and not before:
        at = characterbefore(text, at)
        var code = characterat(text, Int(at))
        if not ignorablecode(code):
            if not casedcode(code):
                return False
            before = True
    if not before:
        return False
    at = end
    while at < countbytes(text):
        var code = characterat(text, Int(at))
        if not ignorablecode(code):
            return not casedcode(code)
        at += characterwidth(code)
    return True


def splittext(text: String, by: String, place: StaticString) raises Failure -> List[String]:
    if by.byte_length() == 0:
        raise emptyseparator(place)
    var parts = List[String]()
    for part in text.split(by):
        parts.append(String(part))
    return parts^


def replaceevery(text: String, part: String, other: String, place: StaticString) raises Failure -> String:
    if part.byte_length() == 0:
        raise emptyseparator(place)
    return text.replace(part, other)


def textbytes(text: String) -> List[UInt8]:
    var data = List[UInt8](capacity=text.byte_length())
    data.extend(text.as_bytes())
    return data^


def textfrombytes(data: Span[UInt8, ImmUnsafeAnyOrigin]) -> Optional[String]:
    """`None` for bytes that are no UTF-8."""
    try:
        return String(StringSpan(from_utf8=data))
    except:
        return None


def textfromcode(code: UInt32) -> Optional[String]:
    """`None` for a number that is no character."""
    if code > 0x10FFFF or (code >= 0xD800 and code < 0xE000):
        return None
    return chr(Int(code))
