# Unions with a tag: the words of a stored one, and the loans of one.

from std.memory import unsafe_memcpy
from std.sys import align_of, size_of

from .block import Releases, addressof, freeblock, makeblock
from .fault import wrongarm
from .place import Around, Read, takefrom


# Both the provider's layout and the host word alignment are known at specialization.
comptime separate[T: AnyType] = align_of[T]() > align_of[UInt64]()
comptime ArmPointer[T: AnyType] = Pointer[T, MutUntrackedOrigin]


def unionwords[*Ts: AnyType]() -> Int:
    """How many words the largest of the types needs."""
    var most = 1
    comptime for i in range(len(Ts)):
        comptime if separate[Ts[i]]:
            comptime assert align_of[ArmPointer[Ts[i]]]() <= align_of[UInt64]()
            comptime assert size_of[ArmPointer[Ts[i]]]() <= size_of[UInt64]()
        else:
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
    return unpackarm[T](parts.words)


@always_inline
def unionarm[count: Int, //, T: AnyType](ref words: Array[UInt64, count]) -> ref[Around[origin_of(words).mut]] T:
    """The selected arm, with access limited by the loan of the union."""
    comptime assert count >= unionwords[T](), "the payload does not fit the union"
    comptime if separate[T]:
        # A live indirect arm owns exactly one aligned allocation of T.
        var at = Pointer(to=words).unsafe_bitcast[ArmPointer[T]]()[]
        return at.unsafe_mut_cast[origin_of(words).mut]().unsafe_origin_cast[Around[origin_of(words).mut]]()[]
    else:
        # The tag selects T in storage of the proven size and alignment.
        return Pointer(to=words).unsafe_bitcast[T]()[]


@always_inline
def putarm[T: Movable, count: Int](mut words: Array[UInt64, count], var value: T):
    comptime assert count >= unionwords[T](), "the payload does not fit the union"
    comptime if separate[T]:
        # The allocation belongs to this arm until it is taken or dropped.
        Pointer(to=words).unsafe_bitcast[ArmPointer[T]]().unsafe_write(makeblock(value^))
    else:
        # The aligned destination is vacant and large enough for T.
        Pointer(to=words).unsafe_bitcast[T]().unsafe_write(value^)


@always_inline
def putbits[T: AnyType, count: Int, //, O: ImmOrigin](
    mut words: Array[UInt64, count], source: Pointer[T, O],
):
    """Only the inline representation of a bits-only value can be copied this way."""
    comptime assert not separate[T] and size_of[T]() <= 8 * count
    # Copy exactly one live T without reading the rest of the word.
    unsafe_memcpy(dest=Pointer(to=words).unsafe_bitcast[T](), src=source, count=1)


@always_inline
def unpackarm[T: Movable](mut words: Array[UInt64, _]) -> T:
    ref place = unionarm[T](words)
    comptime if separate[T]:
        # The consuming path owns the typed block, including after a move of the union.
        var at = Pointer(to=place)
        var value = at.unsafe_take_pointee()
        freeblock(at.unsafe_origin_cast[MutUntrackedOrigin]())
        return value^
    else:
        return takefrom(place)


@always_inline
def deferarm[T: AnyType](ref words: Array[UInt64, _], mut releases: Releases):
    """Schedule the block before pushing the nested work, which runs first even on failure."""
    comptime if separate[T]:
        releases.into(addressof(unionarm[T](words)), 0)


@always_inline
def takearm[T: Movable](var parts: UnionParts[_]) -> T:
    """The value of the arm that is there."""
    return unpackarm[T](parts.words)


@always_inline
def droparm[T: Movable & Deinitable](mut words: Array[UInt64, _]):
    """The end of an arm that Mojo releases by itself."""
    _ = unpackarm[T](words)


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
    comptime assert not separate[T] and size_of[T]() <= 8, "the loan does not fit the union"
    var result = UnionLoan[Read](0, tag)
    # A narrow loan fits in the single initialized word.
    Pointer(to=result.word).unsafe_bitcast[T]().unsafe_write(loan)
    return result


@always_inline
def loanarm[T: ImplicitlyCopyable & Deinitable](loan: UnionLoan[Read]) -> T:
    """The loan of the arm that is there."""
    comptime assert not separate[T] and size_of[T]() <= 8, "the loan does not fit the union"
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
    comptime assert not separate[T] and size_of[T]() <= 24, "the loan does not fit the union"
    var result = WideLoan[Read](tag)
    # The wide representation reserves the full loan width.
    Pointer(to=result.words).unsafe_bitcast[T]().unsafe_write(loan)
    return result


@always_inline
def loanwide[T: ImplicitlyCopyable & Deinitable](loan: WideLoan[Read]) -> T:
    """The loan of the arm that is there."""
    comptime assert not separate[T] and size_of[T]() <= 24, "the loan does not fit the union"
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
