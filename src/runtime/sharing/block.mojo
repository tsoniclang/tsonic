# Blocks with one owner, and releases of any depth.

from std.memory.alloc import unsafe_alloc

from .count import leaveblock
from .fault import Failure
from .place import Around, Read, forget, lend, takefrom

comptime Address = Pointer[NoneType, MutUntrackedOrigin]


@always_inline
def addressof[T: AnyType](ref place: T) -> Address:
    """Where a value is, for a step of a release."""
    # The release stack owns the place until its typed step finishes.
    return Pointer(to=place).unsafe_mut_cast[True]().unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUntrackedOrigin]()


@always_inline
def placeat[T: AnyType](at: Address) -> ref[Around[True]] T:
    """The value at this address."""
    # The step number selects the original payload type.
    return at.unsafe_bitcast[T]().unsafe_origin_cast[Around[True]]()[]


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
    def at(ref self) -> ref[Around[origin_of(self).mut]] Self.T:
        # The box keeps its block live with the access of the loan.
        return self.block.unsafe_mut_cast[origin_of(self).mut]().unsafe_origin_cast[Around[origin_of(self).mut]]()[]

    def take(deinit self) -> Self.T:
        """The value. Its block is freed."""
        # The consuming box owns the only move from this block.
        var value = self.block.unsafe_take_pointee()
        freeblock(self.block)
        return value^


@always_inline
def lendmaybebox[T: Movable](ref place: Optional[Box[T]]) -> Optional[Pointer[T, Read]]:
    """The loan of `T | null` whose value is in a block."""
    if place is None:
        return None
    return lend(place.value().at())


struct ReleaseEntry(ImplicitlyCopyable, Movable):
    var at: Address
    # Which generated step goes on, or 0 for a block that is freed. The address of a function would be refused by Mojo 1.3.0.
    var step: UInt32
    # With which part of the value.
    var part: UInt32

    def __init__(out self, at: Address, step: UInt32, part: UInt32):
        self.at = at
        self.step = step
        self.part = part


struct Releases(Movable):
    """What is still to be released of a structure of any depth. The last entry comes first."""

    # Only continuations. The first step runs directly from the current fields.
    var entries: List[ReleaseEntry]
    var at: Address
    var step: UInt32
    var part: UInt32
    var pending: Optional[Failure]

    def __init__(out self, at: Address, step: UInt32):
        self.entries = List[ReleaseEntry]()
        self.at = at
        self.step = step
        self.part = 0
        self.pending = None

    @always_inline
    def into(mut self, at: Address, step: UInt32):
        """The value at this address is released next."""
        self.entries.append(ReleaseEntry(at, step, 0))

    @always_inline
    def again(mut self, part: UInt32):
        """The value that is released now goes on with this part when what is added after this is released."""
        self.entries.append(ReleaseEntry(self.at, self.step, part))

    def advance(mut self) -> Bool:
        """After the current step, load the next one if any."""
        while len(self.entries) > 0:
            var entry = self.entries.pop()
            if entry.step == 0:
                self.free(entry)
                continue
            self.at = entry.at
            self.step = entry.step
            self.part = entry.part
            return True
        return False

    def free(self, entry: ReleaseEntry):
        """The part says whether the block has owners that are counted: 1 for plain counts, 2 for atomic ones."""
        if entry.part == 0:
            freeblock(entry.at)
        elif entry.part == 1:
            # A release step retains the block until its contents are gone.
            leaveblock[False](entry.at.unsafe_bitcast[UInt32]())
        else:
            leaveblock[True](entry.at.unsafe_bitcast[UInt32]())

    def leave[atomic: Bool](mut self, at: Address):
        """The strong owners of this block give up their weak count, after what is added after this."""
        self.entries.append(ReleaseEntry(at, 0, UInt32(2) if atomic else UInt32(1)))

    def fail(mut self, var failure: Failure):
        """The rest is released all the same. The last error goes on."""
        self.pending = failure^

    def finish(mut self) raises Failure:
        if self.pending is not None:
            raise self.pending.take()


@always_inline
def stepbox[T: Movable](ref box: Box[T], mut releases: Releases, step: UInt32):
    """The value in the block, then the block."""
    # The payload step precedes the scheduled free on the release stack.
    releases.into(box.block.unsafe_bitcast[NoneType](), 0)
    releases.into(addressof(box.block[]), step)


def stepblock(object: Pointer[NoneType, _], mut releases: Releases, step: UInt32):
    """A block without the type of its object: with 0 it is freed, else the object is released next."""
    # The pending step owns this allocation until the final free.
    releases.into(object.unsafe_mut_cast[True]().unsafe_origin_cast[MutUntrackedOrigin](), step)


def stepobject(object: Pointer[NoneType, _], mut releases: Releases, step: UInt32):
    """The object, then its block."""
    stepblock(object, releases, 0)
    stepblock(object, releases, step)


@always_inline
def stepmaybe[T: Movable](ref place: Optional[T], mut releases: Releases, step: UInt32):
    if place is not None:
        releases.into(addressof(place.value()), step)


@always_inline
def stepmaybebox[T: Movable](ref place: Optional[Box[T]], mut releases: Releases, step: UInt32):
    if place is not None:
        stepbox(place.value(), releases, step)


def steplist[T: Movable](ref list: List[T], mut releases: Releases, step: UInt32):
    """The last element first. The part is one more than the number of elements that are left."""
    var left = UInt32(len(list)) if releases.part == 0 else releases.part - 1
    if left == 0:
        takefrom(list).deinit_with(forget[T])
        return
    releases.again(left)
    # The saved cursor counts only the unconsumed list prefix.
    releases.into(addressof(list.unsafe_get(Int(left - 1))), step)


def steparray[T: Movable, count: Int](ref array: Array[T, count], mut releases: Releases, step: UInt32):
    for i in range(count):
        releases.into(addressof(array[i]), step)
