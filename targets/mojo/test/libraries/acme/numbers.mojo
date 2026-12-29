"""Numbers."""


def total(values: Span[Int32, _]) -> Int64:
    """The sum."""
    var result = Int64(0)
    for value in values:
        result += Int64(value)
    return result


def half[dtype: DType, width: SIMDLength, //](x: SIMD[dtype, width]) -> SIMD[dtype, width] where dtype.is_floating_point():
    """Half of each element."""
    return x / 2


def count(value: UInt, other: UInt64) -> UInt:
    """One more."""
    return value + UInt(other)


def wide(value: Int) -> String:
    return "Int"


def wide(value: Int64) -> String:
    return "Int64"


def positive(value: Int32) -> Optional[Int32]:
    return value if value > 0 else Optional[Int32](None)


def named(value: Optional[Int32], var name: Optional[String]) -> String:
    return (name.take() if name else String("nobody")) + String(value.value() if value else 0)


def flip(value: Bool) -> Bool:
    return not value


def many(*values: Int) -> Int:
    return len(values)


def called(work: Some[Boolable]):
    pass


struct Box(Movable):
    var value: Int32

    def __init__(out self):
        self.value = 1
