# Interior is declared with its only private conversion in place.
from .place import Interior

comptime _checked = is_defined["TSONIC_CHECK_RAW"]()
comptime _Live = List[Bool] if _checked else NoneType


struct Slots[T: Movable](Movable):
    """A fixed capacity block of aligned storage. Occupancy belongs to the caller and checked builds track it independently."""
    var base: Pointer[Self.T, MutUntrackedOrigin]
    var capacity: UInt32
    var live: _Live

    def __init__(out self, count: UInt32):
        """Start vacant. Check stride, alignment and total size. A zero extent needs no allocation."""
        ...

    def __deinit__(deinit self):
        """All slots must be vacant. Free only an actual allocation, once."""
        ...

    def check(self, start: UInt32, count: UInt32):
        """Check the whole range before addressing any slot. Subtract only after checking start."""
        ...

    def expect(self, at: UInt32, state: Bool):
        """In checked builds verify the required occupancy before access."""
        ...

    def address(self, at: UInt32) -> Pointer[Self.T, MutUntrackedOrigin]:
        """Internal only, after checking the range. Zero-sized slots share the aligned base."""
        ...

def slotcount[T: Movable](block: Slots[T]) -> UInt32:
    """Return capacity, including vacant slots."""
    ...

def putslot[T: Movable](mut block: Slots[T], at: UInt32, var item: T):
    """Move one occupant into a vacant slot. Mark live only after initialization."""
    ...

def takeslot[T: Movable](mut block: Slots[T], at: UInt32) -> T:
    """Move a live value out once. The slot stays vacant even if ending that value fails."""
    ...

def transferslots[T: Movable](
    mut dst: Slots[T], to: UInt32, mut src: Slots[T], start: UInt32, count: UInt32
):
    """Move a live range into vacant storage in a distinct block. Check both ranges before moving anything."""
    ...

def slideslots[T: Movable](mut block: Slots[T], to: UInt32, start: UInt32, count: UInt32):
    """Check both ranges. Start with live sources and vacant destinations outside the overlap. Move right backwards or left forwards, preserving occupancy. Equal ranges and empty moves do nothing."""
    ...

def accesscell[T: Movable, //, O: Origin](ref[O] cell: Interior[T]) -> type_of(_lendinterior(cell)):
    """Only caller of _lendinterior. The raw author excludes conflicting grants until the last access. Exclusive and read loans use lendmut and lend respectively."""
    ...


def readslot[T: Movable, //, O: ImmOrigin](ref[O] block: Slots[T], at: UInt32) -> Pointer[T, O]:
    """Check the live slot and use its block origin. A change requires exclusive access."""
    ...


def editslot[T: Movable, //, O: MutOrigin](ref[O] block: Slots[T], at: UInt32) -> Pointer[T, O]:
    """Check the live slot and use its block origin. A change requires exclusive access."""
    ...


def exclusivecell[T: Movable, //, O: MutOrigin](ref[O] cell: Interior[T]) -> Pointer[T, O]:
    """Use the grant of the containing cell."""
    ...


def inspectcell[T: Movable, //, O: ImmOrigin](ref[O] cell: Interior[T]) -> Pointer[T, O]:
    """Use the grant of the containing cell."""
    ...
