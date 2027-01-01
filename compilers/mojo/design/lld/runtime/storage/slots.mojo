# Interior is declared with its only private conversion in place.
from .place import Interior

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
