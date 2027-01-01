# Blocks with one owner, and releases of any depth.

from std.memory.alloc import unsafe_alloc

from .fault import Failure
from .place import forget, lend, takefrom

comptime Address = Pointer[NoneType, MutUntrackedOrigin]


@always_inline
def addressof[T: AnyType](ref place: T) -> Address:
    """Where a value is, for a step of a release."""
    # The release stack owns the place until its typed step finishes.
    return Pointer(to=place).unsafe_mut_cast[True]().unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUntrackedOrigin]()


@always_inline
def placeat[T: AnyType](at: Address) -> ref[MutUntrackedOrigin] T:
    """The value at this address."""
    # The release stack owns this address for the selected step.
    return at.unsafe_bitcast[T]()[]


def makeblock[T: Movable](var value: T) -> Pointer[T, MutUntrackedOrigin]:
    # The single owner receives one initialized stable allocation.
    var at = unsafe_alloc[T](1)
    at.unsafe_write(value^)
    return at.unsafe_origin_cast[MutUntrackedOrigin]()


@always_inline
def freeblock[T: AnyType](at: Pointer[T, MutUntrackedOrigin]):
    """The value is taken out already."""
    at.unsafe_free()


struct Block(Movable):
    """A value in a block with one owner that does not know its type."""

    var at: Address
    var drop: def(Address) thin -> None

    def __init__[T: Deinitable & Movable](out self, var value: T):
        # The block records the matching destructor before the address escapes.
        var at = unsafe_alloc[T](1)
        at.unsafe_write(value^)
        self.at = at.unsafe_bitcast[NoneType]()
        self.drop = dropped[T]

    def __deinit__(deinit self):
        self.drop(self.at)


def dropped[T: Deinitable & Movable](at: Address):
    # The matching destructor consumes the only initialized payload.
    var value = at.unsafe_bitcast[T]()
    value.unsafe_deinit_pointee()
    value.unsafe_free()


struct Box[T: Movable](Movable, not Deinitable else "a defect of the compiler: a box that is not released"):
    """An arm of a union that contains the union again, in a block of its own."""

    var block: Pointer[Self.T, MutUntrackedOrigin]

    def __init__(out self, var value: Self.T):
        self.block = makeblock(value^)

    @always_inline
    def at[O: Origin, //](ref[O] self) -> ref[O] Self.T:
        # The box keeps its block live with the access of the loan.
        return self.block.unsafe_mut_cast[O.mut]().unsafe_origin_cast[O]()[]

    def take(deinit self) -> Self.T:
        """The value. Its block is freed."""
        # The consuming box owns the only move from this block.
        var value = self.block.unsafe_take_pointee()
        freeblock(self.block)
        return value^


@always_inline
def lendmaybebox[T: Movable, //, O: ImmOrigin](ref[O] place: Optional[Box[T]]) -> Optional[Pointer[T, O]]:
    """The loan of `T | null` whose value is in a block."""
    if place is None:
        return None
    return lend(place.value().at())


comptime ReleaseAction[E: AnyType] = def(mut Releases[E], E) raises Failure thin -> None


struct HookOrigin[O: Origin](ImplicitlyCopyable, Movable):
    """Name this witness before using value. A type-only use skips the constructor."""
    def __init__(out self):
        comptime assert Self.O.mut, "the drop hook receiver requires a writable origin"

    comptime value = Self.O.unsafe_mut_cast[True]()


@fieldwise_init
struct ReleasePayload[T: AnyType](ImplicitlyCopyable, Movable):
    """The exact type of the next place. No value is read or stored."""
    pass


def payloadtype[T: AnyType](ref value: T) -> ReleasePayload[T]:
    return ReleasePayload[T]()


def elementtype[T: Movable](ref values: List[T]) -> ReleasePayload[T]:
    return ReleasePayload[T]()


def elementtype[T: Movable, count: Int](ref values: Array[T, count]) -> ReleasePayload[T]:
    return ReleasePayload[T]()


def elementtype[T: Movable](ref value: Optional[T]) -> ReleasePayload[T]:
    return ReleasePayload[T]()


def elementtype[T: Movable](ref value: Box[T]) -> ReleasePayload[T]:
    return ReleasePayload[T]()


def boxedtype[T: Movable](ref value: Optional[Box[T]]) -> ReleasePayload[T]:
    return ReleasePayload[T]()


struct ReleaseEntry[E: AnyType](ImplicitlyCopyable, Movable):
    var at: Address
    # Passing the specialized thin function as a value keeps the payload's loan origins.
    var step: ReleaseAction[Self.E]
    var part: UInt32

    def __init__(out self, at: Address, step: ReleaseAction[Self.E], part: UInt32):
        self.at = at
        self.step = step
        self.part = part


struct Releases[E: AnyType](Movable):
    """One active step, its pending continuations and the last observed failure."""

    var entries: List[ReleaseEntry[Self.E]]
    var at: Address
    # Keep the active entry in the list until the first continuation replaces it.
    var scheduled: Bool
    var part: UInt32
    var pending: Optional[Failure]

    def __init__(out self, at: Address, step: ReleaseAction[Self.E]):
        self.entries = List[ReleaseEntry[Self.E]]()
        self.at = at
        self.scheduled = False
        self.entries.append(ReleaseEntry[Self.E](at, step, 0))
        self.part = 0
        self.pending = None

    @always_inline
    def into(mut self, at: Address, step: ReleaseAction[Self.E]):
        var entry = ReleaseEntry[Self.E](at, step, 0)
        if self.scheduled:
            self.entries.append(entry)
        else:
            self.entries[len(self.entries) - 1] = entry
            self.scheduled = True

    @always_inline
    def again(mut self, part: UInt32):
        debug_assert(not self.scheduled, "queue the rest of this value before its children")
        self.entries[len(self.entries) - 1].part = part
        self.scheduled = True

    def run(mut self, executor: Self.E) raises Failure:
        while len(self.entries) != 0:
            var entry = self.entries[len(self.entries) - 1]
            self.at = entry.at
            self.part = entry.part
            self.scheduled = False
            try:
                entry.step(self, executor)
            except failure:
                self.pending = failure^
            if not self.scheduled:
                _ = self.entries.pop()
        if self.pending is not None:
            raise self.pending.take()


def _free[E: AnyType](mut releases: Releases[E], executor: E) raises Failure:
    freeblock(releases.at)


@always_inline
def stepbox[E: AnyType, T: Movable](ref box: Box[T], mut releases: Releases[E], step: ReleaseAction[E]):
    """The payload completes before its storage is freed."""
    var at = addressof(box.block[])
    releases.into(at, _free[E])
    releases.into(at, step)


def _queueblock[E: AnyType](object: Pointer[NoneType, _], mut releases: Releases[E], step: ReleaseAction[E]):
    # The pending step owns this allocation until the final free.
    releases.into(object.unsafe_mut_cast[True]().unsafe_origin_cast[MutUntrackedOrigin](), step)


def stepblock[E: AnyType](object: Pointer[NoneType, _], mut releases: Releases[E]):
    _queueblock(object, releases, _free[E])


def stepobject[E: AnyType](object: Pointer[NoneType, _], mut releases: Releases[E], step: ReleaseAction[E]):
    stepblock(object, releases)
    _queueblock(object, releases, step)


@always_inline
def stepmaybe[E: AnyType, T: Movable](ref place: Optional[T], mut releases: Releases[E], step: ReleaseAction[E]):
    if place is not None:
        releases.into(addressof(place.value()), step)


@always_inline
def stepmaybebox[E: AnyType, T: Movable](ref place: Optional[Box[T]], mut releases: Releases[E], step: ReleaseAction[E]):
    if place is not None:
        stepbox(place.value(), releases, step)


def steplist[E: AnyType, T: Movable](ref list: List[T], mut releases: Releases[E], step: ReleaseAction[E]):
    """The last element first. The part is one more than the number of elements that are left."""
    var left = UInt32(len(list)) if releases.part == 0 else releases.part - 1
    if left == 0:
        takefrom(list).deinit_with(forget[T])
        return
    releases.again(left)
    # The saved cursor counts only the unconsumed list prefix.
    releases.into(addressof(list[Int(left - 1)]), step)


def steparray[E: AnyType, T: Movable, count: Int](ref array: Array[T, count], mut releases: Releases[E], step: ReleaseAction[E]):
    for i in range(count):
        releases.into(addressof(array[i]), step)
