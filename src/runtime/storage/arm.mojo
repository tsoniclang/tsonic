# Unions with a tag: the words of a stored one, and the loans of one.

from std.memory import unsafe_memcpy
from std.sys import size_of

from .fault import wrongarm
from .place import Around, Read, takefrom


def unionwords[*Ts: AnyType]() -> Int:
    """How many words the largest of the types needs."""
    var most = 1
    comptime for i in range(len(Ts)):
        most = max(most, (size_of[Ts[i]]() + 7) // 8)
    return most


struct UnionParts[count: Int](Movable):
    """A value on its way from one union to another. Nothing releases it on this way."""

    var words: Array[UInt64, Self.count]
    var tag: UInt32

    @always_inline
    def __init__(out self, tag: UInt32):
        self.words = Array[UInt64, Self.count](fill=0)
        self.tag = tag


@always_inline
def noarm() -> UnionParts[1]:
    """Absence."""
    return UnionParts[1](0)


@always_inline
def armof[T: Movable](var value: T, tag: UInt32) -> UnionParts[unionwords[T]()]:
    """The value of one arm."""
    var parts = UnionParts[unionwords[T]()](tag)
    putarm(parts.words, value^)
    return parts^


@always_inline
def maybearm[T: Movable](var value: Optional[T], tag: UInt32) -> UnionParts[unionwords[T]()]:
    """From `T | null` to a union with more arms."""
    var parts = UnionParts[unionwords[T]()](0)
    if value is not None:
        parts.tag = tag
        putarm(parts.words, value.take())
    value^.deinit_assert_empty()
    return parts^


@always_inline
def partsof[count: Int](words: Array[UInt64, count], tag: UInt32) -> UnionParts[count]:
    """What is in a stored union. The union gives it up."""
    var parts = UnionParts[count](tag)
    parts.words = words.copy()
    return parts^


@always_inline
def wordsin[count: Int](parts: UnionParts[_]) -> Array[UInt64, count]:
    """The words of the arm in a union of another size. The program has tested that this union has the arm."""
    var words = Array[UInt64, count](fill=0)
    comptime n = min(count, parts.count)
    Span(words)[:n].copy_from(Span(parts.words)[:n])
    return words^


@always_inline
def optionalof[T: Movable](var parts: UnionParts[_], tag: UInt32) -> Optional[T]:
    """From a union with more arms to `T | null`, after a test."""
    if parts.tag == 0:
        return None
    if parts.tag != tag:
        wrongarm()
    return takefrom(unionarm[T](parts.words))


@always_inline
def unionarm[T: AnyType](ref words: Array[UInt64, _]) -> ref[Around[origin_of(words).mut]] T:
    """An arm in the words of a stored union."""
    # The tag selects T in aligned storage large enough for that arm.
    return Pointer(to=words).unsafe_bitcast[T]()[]


@always_inline
def putarm[T: Movable](mut words: Array[UInt64, _], var value: T):
    # The destination arm is vacant and sized for T.
    Pointer(to=words).unsafe_bitcast[T]().unsafe_write(value^)


@always_inline
def putbits[T: AnyType](mut words: Array[UInt64, _], source: Pointer[T, Read]):
    """Copy exactly one arm whose entire value is its bits. Its source can be smaller than a word."""
    # Copy exactly one live T without reading the rest of the word.
    unsafe_memcpy(dest=Pointer(to=words).unsafe_bitcast[T](), src=source, count=1)


@always_inline
def takearm[T: Movable](var parts: UnionParts[_]) -> T:
    """The value of the arm that is there."""
    return takefrom(unionarm[T](parts.words))


@always_inline
def droparm[T: Movable & Deinitable](mut words: Array[UInt64, _]):
    """The end of an arm that Mojo releases by itself."""
    _ = takefrom(unionarm[T](words))


struct UnionLoan[r: ImmOrigin](ImplicitlyCopyable, TrivialRegisterPassable):
    """The loan for reading of any union: a pointer to the arm, or the bits of a number, and the tag of the arm."""

    var word: UInt64
    var tag: UInt32

    @always_inline
    def __init__(out self, word: UInt64, tag: UInt32):
        self.word = word
        self.tag = tag


@always_inline
def partsof(loan: UnionLoan[Read]) -> UnionParts[unionwords[UInt64]()]:
    """After a test for scalar arms the loan holds the bits of the value itself."""
    return armof(loan.word, loan.tag)


@always_inline
def armloan[T: ImplicitlyCopyable & Deinitable](loan: T, tag: UInt32) -> UnionLoan[Read]:
    """The loan of an arm as the loan of a union: a pointer, or a number itself."""
    var result = UnionLoan[Read](0, tag)
    # A narrow loan fits in the single initialized word.
    Pointer(to=result.word).unsafe_bitcast[T]().unsafe_write(loan)
    return result


@always_inline
def loanarm[T: ImplicitlyCopyable & Deinitable](loan: UnionLoan[Read]) -> T:
    """The loan of the arm that is there."""
    var word = loan.word
    # The arm tag selects the original narrow loan type.
    return Pointer(to=word).unsafe_bitcast[T]()[]


@always_inline
def maybeloan[T: ImplicitlyCopyable & Deinitable](loan: Optional[T], tag: UInt32) -> UnionLoan[Read]:
    """From the loan of `T | null` to the loan of a union with more arms."""
    return UnionLoan[Read](0, 0) if loan is None else armloan(loan.value(), tag)


@always_inline
def loanmaybe[T: ImplicitlyCopyable & Deinitable](loan: UnionLoan[Read]) -> Optional[T]:
    """From the loan of a union to that of `T | null`, after a test."""
    if loan.tag == 0:
        return None
    return loanarm[T](loan)


struct WideLoan[r: ImmOrigin](ImplicitlyCopyable):
    """The loan for reading of a union with an arm whose loan needs more than one word."""

    var words: Array[UInt64, 3]
    var tag: UInt32

    def __init__(out self, tag: UInt32):
        self.words = Array[UInt64, 3](fill=0)
        self.tag = tag

    def __init__(out self, loan: UnionLoan[Self.r]):
        self.words = Array[UInt64, 3](fill=loan.word)
        self.tag = loan.tag

    def __init__(out self, *, copy: Self):
        self.words = copy.words.copy()
        self.tag = copy.tag


@always_inline
def widearm[T: ImplicitlyCopyable & Deinitable](loan: T, tag: UInt32) -> WideLoan[Read]:
    """The loan of an arm as the loan of the union."""
    var result = WideLoan[Read](tag)
    # The wide representation reserves the full loan width.
    Pointer(to=result.words).unsafe_bitcast[T]().unsafe_write(loan)
    return result


@always_inline
def loanwide[T: ImplicitlyCopyable & Deinitable](loan: WideLoan[Read]) -> T:
    """The loan of the arm that is there."""
    # The active arm determines the original wide loan type.
    return Pointer(to=loan.words).unsafe_bitcast[T]()[]


@always_inline
def maybewide[T: ImplicitlyCopyable & Deinitable](loan: Optional[T], tag: UInt32) -> WideLoan[Read]:
    return WideLoan[Read](0) if loan is None else widearm(loan.value(), tag)


@always_inline
def widemaybe[T: ImplicitlyCopyable & Deinitable](loan: WideLoan[Read]) -> Optional[T]:
    if loan.tag == 0:
        return None
    return loanwide[T](loan)


@always_inline
def narrowloan(loan: WideLoan[Read]) -> UnionLoan[Read]:
    """After a test no arm is left whose loan needs more than one word."""
    return UnionLoan[Read](loan.words[0], loan.tag)
