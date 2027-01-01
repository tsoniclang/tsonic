# Specification part 18 sets the spelling. Produce shortest round-tripping digits in the original format.
# Store a counted prefix of ASCII digits, sign and punctuation, with room for either notation.
struct DecimalBuffer(Movable):
    var bytes: Array[UInt8, 32]
    var count: Int

    def __init__(out self):
        """Start with no readable bytes."""
        ...

    def append(mut self, digit: UInt8):
        """Append one ASCII byte at the end of the initialized prefix within its fixed capacity."""
        ...

    def text(self) -> String:
        """Construct a string from the initialized prefix only."""
        ...

def textof32(value: Float32) -> String:
    """Render a Float32 with shortest digits for its own precision and the source notation."""
    ...

def textof64(value: Float64) -> String:
    """Render a Float64 without changing the significant digits during notation selection."""
    ...

def notation(text: String) -> String:
    """Preserve the signed magnitude and shortest digits. Use scientific notation for a decimal point above 21 or at most minus 6."""
    ...

def exponentof(text: String, start: Int) -> Int:
    """Parse the signed decimal exponent starting at the supplied position in a formatted magnitude."""
    ...

def withoutexponent(mut into: DecimalBuffer, digits: DecimalBuffer, point: Int):
    """Place the point at the given digit offset, adding leading or trailing zeros only where required."""
    ...

def withexponent(mut into: DecimalBuffer, digits: DecimalBuffer, exponent: Int):
    """Write a leading digit, any fractional suffix, and a signed exponent in decimal."""
    ...

def textof16[D: DType](value: Scalar[D]) -> String:
    """Select shortest digits that round to the original binary16 or bfloat16 using the exact rounding interval and ties to even."""
    ...
