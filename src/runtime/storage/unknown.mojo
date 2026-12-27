# `Unknown`: no value, a truth value, a number, a text or a handle of a library, of which only the questions here show what it is.

from std.memory import ArcPointer, bitcast

from .block import Block


struct Unknown(ImplicitlyCopyable):
    # 0 absence, 1 a truth value, 2 a signed and 3 an unsigned integer, 4 a float, 5 a text, 6 a handle.
    var tag: UInt32
    var bits: UInt64
    var text: String
    # The handle. Every copy counts, also on another thread.
    var handle: Optional[ArcPointer[Block]]

    def __init__(out self, tag: UInt32, bits: UInt64, var text: String):
        self.tag = tag
        self.bits = bits
        self.text = text^
        self.handle = None


def absentvalue() -> Unknown:
    return Unknown(0, 0, "")


def truthvalue(value: Bool) -> Unknown:
    return Unknown(1, UInt64(value), "")


def textvalue(var value: String) -> Unknown:
    return Unknown(5, 0, value^)


def handlevalue[T: Deinitable & Movable](var value: T) -> Unknown:
    var result = Unknown(6, 0, "")
    result.handle = ArcPointer(Block(value^))
    return result^


def numbervalue[D: DType](value: Scalar[D]) -> Unknown:
    comptime if D.is_floating_point():
        return Unknown(4, bitcast[DType.uint64](Float64(value)), "")
    elif D.is_unsigned():
        return Unknown(3, UInt64(value), "")
    else:
        return Unknown(2, UInt64(Int64(value)), "")


def unknowntext(value: Unknown) -> Optional[String]:
    if value.tag != 5:
        return None
    return value.text


def unknowntruth(value: Unknown) -> Optional[Bool]:
    if value.tag != 1:
        return None
    return value.bits != 0


def unknownnumber[D: DType](value: Unknown) -> Optional[Scalar[D]]:
    """The same number as this type, if the type has it."""
    if value.tag == 2:
        return exactly[D](Int128(Int64(value.bits)))
    if value.tag == 3:
        return exactly[D](Int128(value.bits))
    if value.tag == 4:
        return exactfloat[D](bitcast[DType.float64](value.bits), value.bits)
    return None


def exactly[D: DType](value: Int128) -> Optional[Scalar[D]]:
    comptime if D == DType.float16:
        if value < -65504 or value > 65504:
            return None
    var result = value.cast[D]()
    if result.cast[DType.int128]() != value:
        return None
    return result


def exactfloat[D: DType](value: Float64, bits: UInt64) -> Optional[Scalar[D]]:
    comptime if D.is_floating_point():
        var result = value.cast[D]()
        if result.cast[DType.float64]() != value and value == value:
            return None
        return result
    else:
        # An integer has no -0. The limits keep the conversion inside of what `Int128` has.
        if bits == UInt64(1) << 63 or not (value > -2.0e19 and value < 2.0e19):
            return None
        var whole = Int128(value)
        if Float64(whole) != value:
            return None
        return exactly[D](whole)


def unknownabsent(value: Unknown) -> Bool:
    return value.tag == 0
