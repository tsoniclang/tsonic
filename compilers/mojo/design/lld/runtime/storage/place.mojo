# LLD. The caller supplies the origin and mutability in each reference.
# holding keeps matching projections. save infers an initialized stack
# loan's type so the last access also ends the owner's native loan.
# A wider carrier requires the selected backing and lifetime.
# Three lifetime tests move an owning String before and after last use.
def lend[T: AnyType, //, O: ImmOrigin](ref[O] place: T) -> Pointer[T, O]:
    """Read from the original place and preserve O through projections."""
    ...

def lendmut[T: AnyType, //, O: MutOrigin](ref[O] place: T) -> Pointer[T, O]:
    """Require mutable access at the argument and keep its origin."""
    ...

def _lendstate[T: Movable & Deinitable](ref place: Atomic[T]) -> Pointer[Atomic[T], Change]:
    """Only the atomic operations and the OS lock over an atomic word can mutate this cell."""
    ...
