# LLD. The caller supplies the origin and mutability in each reference.
# holding keeps matching projections. save infers an initialized stack
# loan's type so the last access also ends the owner's native loan.
# A wider carrier requires the selected backing and lifetime.
# Three lifetime tests move an owning String before and after last use.
# The optional case consumes the loan wrapper with takeoption at last use,
# then moves the owner. A loan used after the move must be rejected.
def lend[T: AnyType, //, O: ImmOrigin](ref[O] place: T) -> Pointer[T, O]:
    """Read from the original place and preserve O through projections."""
    ...

def lendmut[T: AnyType, //, O: MutOrigin](ref[O] place: T) -> Pointer[T, O]:
    """Require mutable access at the argument and keep its origin."""
    ...

def _lendstate[T: Movable & Deinitable](ref place: Atomic[T]) -> Pointer[Atomic[T], Change]:
    """Only the atomic operations and the OS lock over an atomic word can mutate this cell."""
    ...

# Keep the cell with the conversion to constrain its type without a reverse dependency on slots.
@fieldwise_init
struct Interior[T: Movable](Movable, Deinitable where conforms_to(T, Deinitable)):
    var value: Self.T

    def opencell(deinit self) -> Self.T:
        """Consume the cell and transfer its sole occupant."""
        ...

# Inventory | _lendinterior | unsafe_mut_cast[True] | 1 | accesscell alone. The raw author excludes conflicting grants for the lifetime of the loan.
def _lendinterior[T: Movable](ref cell: Interior[T]) -> Pointer[T, Change]:
    """Grant only the existing occupant of Interior. Keep the address and origin. An ordinary field is not an Interior."""
    ...

def lendmaybe[T: Movable](ref place: Optional[T]) -> Optional[Pointer[T, Read]]:
    """Lend a present payload as the wildcard loan that every function of the program takes, or give None. The compiler has proven that the owner outlives the loan."""
    ...

def copymaybe[T: Copyable, //, O: ImmOrigin](loan: Optional[Pointer[T, O]]) -> Optional[T]:
    """Copy from the same origin without requiring conversion to a wildcard loan."""
    ...
