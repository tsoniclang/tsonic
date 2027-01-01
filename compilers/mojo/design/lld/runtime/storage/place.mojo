# LLD. The caller supplies the origin and mutability in each reference.
# holding keeps matching projections. save infers an initialized stack
# loan's type so the last access also ends the owner's native loan.
# A wider carrier requires the selected backing and lifetime.
# Three lifetime tests move an owning String before and after last use.
# The optional case consumes the loan wrapper with takeoption at last use,
# then moves the owner. A loan used after the move must be rejected.
# The empty origin set contains no place. Changing its mutability grants access to nothing.
comptime EmptyChange = origin_of().unsafe_mut_cast[True]()

def lend[T: AnyType, //, O: ImmOrigin](ref[O] place: T) -> Pointer[T, O]:
    """Read from the original place and preserve O through projections."""
    ...

def within[O: ImmOrigin, T: AnyType, P: ImmOrigin](ref[P] place: T) -> Pointer[T, O]:
    """Only the selected interior place kept live and stable by its owner may use O. The caller supplies the proven owner origin as O."""
    ...

def withinmut[O: MutOrigin, T: AnyType, P: MutOrigin](ref[P] place: T) -> Pointer[T, O]:
    """At a change return only, pass the origin of the exact root of this stable mutable projection."""
    ...

def withintext[O: ImmOrigin](text: StringSpan) -> StringSpan[O]:
    """At a return, the same already valid bytes remain stable in their owner throughout the selected O. The caller supplies that origin."""
    ...

def constantplace[T: Movable, name: StaticString, make: def() thin -> T]() -> Pointer[T, ImmStaticOrigin]:
    """The published allocation keeps the same address throughout the process."""
    ...

def lendmut[T: AnyType, //, O: MutOrigin](ref[O] place: T) -> Pointer[T, O]:
    """Require mutable access at the argument and keep its origin."""
    ...

def _lendstate[T: Movable & Deinitable, //, O: Origin](ref[O] place: Atomic[T]) -> type_of(Pointer(to=place).unsafe_mut_cast[True]()):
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
def _lendinterior[T: Movable, //, O: Origin](ref[O] cell: Interior[T]) -> type_of(Pointer(to=cell.value).unsafe_mut_cast[True]()):
    """Grant only the existing occupant of Interior. Keep the address and origin. An ordinary field is not an Interior."""
    ...

def lendmaybe[T: Movable, //, O: ImmOrigin](ref[O] place: Optional[T]) -> Optional[Pointer[T, O]]:
    """Return None for absence. Otherwise the optional keeps its payload in place throughout the read."""
    ...

def copymaybe[T: Copyable, //, O: ImmOrigin](loan: Optional[Pointer[T, O]]) -> Optional[T]:
    """Copy from the same origin without requiring conversion to a wildcard loan."""
    ...


def placeas[S: AnyType, O: Origin, //, T: AnyType](ref[O] place: S) -> ref[O] T:
    """Only a layout-equivalent projection of the same live place. Preserve its access and origin."""
    ...
