# Texts that are made from parts.

from std.memory import unsafe_memcpy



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
