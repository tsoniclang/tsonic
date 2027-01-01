# A union on a device: a tag and the words of its arm.

from std.sys import align_of, size_of

from .block import freeblock, makeblock
from .fault import wrongarm
from .place import takefrom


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
def unionarm[count: Int, O: Origin, //, T: AnyType](ref[O] words: Array[UInt64, count]) -> ref[O] T:
    """The selected arm, with access limited by the loan of the union."""
    comptime assert count >= unionwords[T](), "the payload does not fit the union"
    comptime if separate[T]:
        # A live indirect arm owns exactly one aligned allocation of T.
        var at = Pointer(to=words).unsafe_bitcast[ArmPointer[T]]()[]
        return at.unsafe_mut_cast[O.mut]().unsafe_origin_cast[O]()[]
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
def takearm[T: Movable](var parts: UnionParts[_]) -> T:
    """The value of the arm that is there."""
    return unpackarm[T](parts.words)
