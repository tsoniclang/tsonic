# `Shared` and `Weak`: a block with the counts of `count` and the value. The step to zero comes first and closes `upgrade`, then the
# value ends, and then the weak count of the strong owners. Whether the counts are atomic decides `layout/thread`.

from .block import Address, Releases, addressof, freeblock, makeblock
from .count import Counts, addowner, addunlessgone, leaveblock, leaveowner
from .place import Planned, Read


struct Counted[T: AnyType](Movable where conforms_to(T, Movable), not Deinitable else "a defect of the compiler: a block whose value is not released"):
    var strong: UInt32
    var weak: UInt32
    var value: Self.T

    def __init__(out self, var value: Self.T) where conforms_to(Self.T, Movable):
        self.strong = 1
        self.weak = 1
        self.value = value^


struct Shared[T: AnyType, atomic: Bool](Movable, Copyable, Deinitable where conforms_to(T, Deinitable) and conforms_to(T, Movable)):
    """An owner. If the value has a planned release, its last owner has too."""

    var block: Pointer[Counted[Self.T], MutUntrackedOrigin]

    def __init__(out self, var value: Self.T) where conforms_to(Self.T, Movable):
        self.block = makeblock(Counted(value^))

    def __init__(out self, block: Pointer[Counted[Self.T], MutUntrackedOrigin]):
        """For an owner that is counted already."""
        self.block = block

    def __init__(out self, *, copy: Self):
        addowner[Self.atomic](copy.counts())
        self.block = copy.block

    def __deinit__(deinit self) where conforms_to(Self.T, Deinitable) and conforms_to(Self.T, Movable):
        # Only the last strong release takes the value from the counted block.
        var counts = self.block.unsafe_bitcast[UInt32]()
        if leaveowner[Self.atomic](counts):
            _ = Pointer(to=self.block[].value).unsafe_take_pointee()
            leaveblock[Self.atomic](counts)

    @always_inline
    def counts(self) -> Counts:
        # The strong count is the first word of the block.
        return self.block.unsafe_bitcast[UInt32]()

    @always_inline
    def open(deinit self) -> Pointer[Counted[Self.T], MutUntrackedOrigin]:
        """The block. The owner is still counted."""
        return self.block


struct Weak[T: AnyType, atomic: Bool](Movable, Copyable):
    var block: Pointer[Counted[Self.T], MutUntrackedOrigin]

    def __init__(out self, block: Pointer[Counted[Self.T], MutUntrackedOrigin]):
        """For a weak owner that is counted already."""
        self.block = block

    def __init__(out self, *, copy: Self):
        # Copying a weak handle increments the second count word.
        addowner[Self.atomic](copy.block.unsafe_bitcast[UInt32]().unsafe_offset(1))
        self.block = copy.block

    def __deinit__(deinit self):
        # A weak reference keeps the header alive until its own release.
        leaveblock[Self.atomic](self.block.unsafe_bitcast[UInt32]())


@always_inline
def sharedvalue[T: Movable, atomic: Bool](owner: Shared[T, atomic]) -> Pointer[T, Read]:
    """The value behind an owner."""
    # A strong owner keeps the payload live for this read.
    return Pointer(to=owner.block[].value).unsafe_mut_cast[False]().unsafe_origin_cast[Read]()


def weakof[T: Movable, atomic: Bool](owner: Shared[T, atomic]) -> Weak[T, atomic]:
    # The second count word tracks weak handles independently.
    addowner[atomic](owner.counts().unsafe_offset(1))
    return Weak[T, atomic](owner.block)


def upgradeweak[T: Movable, atomic: Bool](owner: Weak[T, atomic]) -> Optional[Shared[T, atomic]]:
    """A strong owner if there is still one, in one step with the test."""
    # Increment the first count only while a strong owner remains.
    if not addunlessgone[atomic](owner.block.unsafe_bitcast[UInt32]()):
        return None
    return Shared[T, atomic](owner.block)


def releaseshared[T: Planned, atomic: Bool](var owner: Shared[T, atomic]) raises T.Error:
    """The end of an owner of a value with a planned release. The strong count is 0 before the release begins, and the block goes
    also after one that fails."""
    var block = owner^.open()
    # Only the final strong owner may move the payload to release it.
    var counts = block.unsafe_bitcast[UInt32]()
    if not leaveowner[atomic](counts):
        return
    var value = Pointer(to=block[].value).unsafe_take_pointee()
    try:
        value^.release()
    finally:
        leaveblock[atomic](counts)


@always_inline
def startshared[T: Movable, atomic: Bool](var owner: Shared[T, atomic], step: UInt32) -> Optional[Releases]:
    """Start a traversal at the payload only when the strong count reaches zero."""
    var block = owner^.open()
    # The last strong step schedules the block after its contents.
    if not leaveowner[atomic](block.unsafe_bitcast[UInt32]()):
        return None
    var releases = Releases(addressof(block[].value), step)
    releases.leave[atomic](block.unsafe_bitcast[NoneType]())
    return releases^


def stepshared[T: Movable, atomic: Bool](ref owner: Shared[T, atomic], mut releases: Releases, step: UInt32):
    """The last owner releases the value next, then gives up the weak count."""
    var block = owner.block
    # The release stack retains the header until its final weak release.
    if leaveowner[atomic](block.unsafe_bitcast[UInt32]()):
        releases.leave[atomic](block.unsafe_bitcast[NoneType]())
        releases.into(addressof(block[].value), step)
