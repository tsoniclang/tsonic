# The selected width and signedness belong to D. A failed Calculated carries zero and a separate failure flag.
# Single precision NaN.
comptime nan32: Float32 = nan[DType.float32]()

# Double precision NaN.
comptime nan64: Float64 = nan[DType.float64]()

# Positive single precision infinity.
comptime infinity32: Float32 = inf[DType.float32]()

# Positive double precision infinity.
comptime infinity64: Float64 = inf[DType.float64]()

def magnitude[D: DType](value: Scalar[D]) -> Scalar[unsigned[D]()]:
    """Return the absolute magnitude as an unsigned word, including the signed minimum."""
    ...

def unsigned[D: DType]() -> DType:
    """Use the unsigned integer format of the same width."""
    ...

def quotient[D: DType](left: Scalar[D], right: Scalar[D]) -> Scalar[D]:
    """For nonzero right truncate toward zero. The signed minimum divided by minus one wraps to itself."""
    ...

def remainder[D: DType](left: Scalar[D], right: Scalar[D]) -> Scalar[D]:
    """For nonzero right return the remainder with the sign of left, including zero for signed minimum modulo minus one."""
    ...

def divide[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    """Fail at the site on a zero divisor, otherwise return the wrapping quotient."""
    ...

def modulo[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    """Fail at the site on a zero divisor, otherwise return the signed or unsigned remainder."""
    ...

def remainder32(left: Float32, right: Float32) -> Float32:
    """Compute the binary32 remainder toward zero with the dividend sign, including signed zero. Handle exceptional operands before reduction."""
    ...

def remainder64(left: Float64, right: Float64) -> Float64:
    """Compute the binary64 remainder toward zero, preserving subnormal precision and the dividend sign for zero."""
    ...

# A value or a failed result for callers that handle overflow without raising here.
struct Calculated[D: DType](ImplicitlyCopyable):
    var value: Scalar[Self.D]
    var failed: Bool

    def __init__(out self, value: Scalar[Self.D], failed: Bool):
        """Clear the stored value when failed. Preserve every bit on success."""
        ...

    def checked(self, place: StaticString) raises Failure -> Scalar[Self.D]:
        """Raise overflow at the caller's place on failure and return the stored result otherwise."""
        ...

def tryplus[D: DType](left: Scalar[D], right: Scalar[D]) -> Calculated[D]:
    """Detect a mathematical sum outside the selected integer range without raising."""
    ...

def plus[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    """Return the exact representable sum or raise overflow."""
    ...

def tryminus[D: DType](left: Scalar[D], right: Scalar[D]) -> Calculated[D]:
    """Detect a mathematical difference outside the selected integer range without raising."""
    ...

def minus[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    """Return the exact representable difference or raise overflow."""
    ...

def trytimes[D: DType](left: Scalar[D], right: Scalar[D]) -> Calculated[D]:
    """Detect overflow of the full product, including negative results at the signed minimum."""
    ...

def times[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    """Return the exact representable product or raise overflow."""
    ...

def power[D: DType](base: Scalar[D], exponent: UInt32) -> Scalar[D]:
    """Raise the base to a nonnegative exponent with wrapping products. Exponent zero gives one."""
    ...

def trypower[D: DType](base: Scalar[D], exponent: UInt32) -> Calculated[D]:
    """Check the products needed for the supplied exponent. A final unused square must never cause failure."""
    ...

def powerchecked[D: DType](base: Scalar[D], exponent: UInt32, place: StaticString) raises Failure -> Scalar[D]:
    """Raise overflow if the required integer power is unrepresentable."""
    ...

def trynegative[D: DType](value: Scalar[D]) -> Calculated[D]:
    """Test whether the mathematical negation is representable."""
    ...

def negative[D: DType](value: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    """Return the negation or raise overflow at the supplied location."""
    ...

def dividechecked[D: DType](left: Scalar[D], right: Scalar[D], place: StaticString) raises Failure -> Scalar[D]:
    """Check zero first and then the signed minimum divided by minus one. Otherwise truncate toward zero."""
    ...

def tryleft[D: DType](value: Scalar[D], count: UInt32) -> Calculated[D]:
    """Reject a count at or above the word width before conversion. Shift in zeros and discard outgoing high bits."""
    ...

def left[D: DType](value: Scalar[D], count: UInt32, place: StaticString) raises Failure -> Scalar[D]:
    """Raise the shift-count failure on an invalid count and return the wrapping left shift otherwise."""
    ...

def tryright[D: DType](value: Scalar[D], count: UInt32) -> Calculated[D]:
    """Validate the full count before shifting. Extend the sign of signed inputs and use zeros for unsigned inputs."""
    ...

def trylogical[D: DType](value: Scalar[D], count: UInt32) -> Calculated[D]:
    """Shift the same bits as an unsigned word, then restore the original type and preserve count failure."""
    ...

def right[D: DType](value: Scalar[D], count: UInt32, place: StaticString) raises Failure -> Scalar[D]:
    """Raise the shift-count failure on an invalid count and return the native signed or unsigned right shift otherwise."""
    ...

def tryleftchecked[D: DType](value: Scalar[D], count: UInt32) -> Calculated[D]:
    """Check the count first, then reject any result whose reverse shift does not restore the operand."""
    ...

def leftchecked[D: DType](value: Scalar[D], count: UInt32, place: StaticString) raises Failure -> Scalar[D]:
    """Distinguish an excessive shift count from an otherwise valid count that causes overflow."""
    ...

def halfBits(bits: UInt16) -> Float16:
    """Interpret the supplied sixteen bits as binary16 without numeric conversion."""
    ...

def bfloatBits(bits: UInt16) -> BFloat16:
    """Interpret the supplied sixteen bits as bfloat16 without numeric conversion."""
    ...

def toHalf[D: DType](value: Scalar[D]) -> Float16:
    """Round once at binary16 precision, preserving sign, exceptional values and subnormal boundaries.
    Convert Float64 directly. Float32 represents every bfloat16 and every integer in the
    binary16 range exactly. Integers too large for exact Float32 conversion already overflow
    binary16, so this intermediate conversion cannot change the rounded result.
    """
    ...

def toBfloat[D: DType](value: Scalar[D]) -> BFloat16:
    """Round once at bfloat16 precision with ties to even. A carry can produce infinity."""
    ...

def remainder16[D: DType](left: Scalar[D], right: Scalar[D]) -> Scalar[D]:
    """Use the actual exponent and significand widths of the selected sixteen-bit format for the binary remainder."""
    ...

def trynarrow[To: DType, From: DType](value: Scalar[From]) -> Calculated[To]:
    """Require an exact integer round trip and the same sign. A sign-changing reinterpretation fails."""
    ...

def narrow[To: DType, From: DType](value: Scalar[From], place: StaticString) raises Failure -> Scalar[To]:
    """Report overflow for an unrepresentable integer conversion."""
    ...

def trywhole[To: DType, From: DType](value: Scalar[From]) -> Calculated[To]:
    """Truncate toward zero before checking the inclusive lower and exclusive upper integer limits. Reject NaN and infinities."""
    ...

def whole[To: DType, From: DType](value: Scalar[From], place: StaticString) raises Failure -> Scalar[To]:
    """Report a conversion failure for an invalid integer result and return the truncated value otherwise."""
    ...

def numeric_type[T: AnyType]() -> DType:
    """Return the native dtype for a supported scalar type selected at compile time."""
    ...
