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

# The caller has exclusive access to the affected storage throughout each transfer.
# The selected move and release plan records vacancy even if Mojo still sees a value.
def takefrom[T: Movable](ref place: T) -> T:
    """Transfer the one live value. The place is vacant until filled or abandoned by its owner."""
    ...

def fillplace[T: Movable](ref place: T, var value: T):
    """Initialize a vacant, aligned place with the transferred value. No previous occupant can need an end."""
    ...

def exchangeplace[T: Movable](ref place: T, var value: T) -> T:
    """Take a live value once and install its replacement before returning the old owner. No observer can see the vacancy."""
    ...

def takeoption[T: Movable](var value: Optional[T]) -> T:
    """Only on a proven present arm, take the occupant and consume the empty optional. No second end of the occupant."""
    ...

def endvalue[T: Deinitable & Movable](var value: T):
    """Consume a value with a native destructor here, after its final use."""
    ...

def forget[T: Movable](var value: T):
    """Discard only a shell whose contents were already transferred or ended. No obligation may remain."""
    ...

def valueas[S: Movable, //, T: Movable](var value: S) -> T:
    """Transfer once between representations of identical layout and ownership. Changing loan spelling cannot extend a loan or grant access."""
    ...

struct Space[T: Movable](Movable):
    """The frame tracks vacancy on each path. No move of this storage is permitted while it has an occupant."""
    var value: MaybeUninit[Self.T]

    def __init__(out self):
        """Begin vacant."""
        ...

    def __init__(out self, *, deinit move: Self):
        """Transfer an empty frame slot into a new empty slot before initialization."""
        ...

    def __deinit__(deinit self):
        """Discard vacant storage after generated cleanup has consumed every live occupant."""
        ...

    def at[O: Origin, //](ref[O] self) -> ref[O] Self.T:
        """Only a live slot can be accessed. Keep its origin and access, and exclude take until last use."""
        ...

    def fill(mut self, var value: Self.T):
        """Vacant to live, with one new owner."""
        ...

    def take(mut self) -> Self.T:
        """Live to vacant, transferring the occupant once."""
        ...

# Shared supplies a legal order for the operation. Codes 0 through 4 denote
# relaxed, acquire, release, acquire-release and sequential consistency respectively.
# Keep all access atomic. No operation exposes a mutable reference to its caller.
def atomicload[dtype: DType, //, order: Int](cell: Atomic[Scalar[dtype]]) -> Scalar[dtype]:
    """Read once at the requested load order."""
    ...

def atomicstore[dtype: DType, //, order: Int](ref cell: Atomic[Scalar[dtype]], next: Scalar[dtype]):
    """Publish next at the requested store order through the atomic grant."""
    ...

def atomiccompare[dtype: DType, //, success: Int, failure: Int](
    ref cell: Atomic[Scalar[dtype]], var expected: Scalar[dtype], desired: Scalar[dtype]
) -> Scalar[dtype]:
    """Strong comparison. Store desired only on equality. Return the observed old value on either path using that path's order."""
    ...

def atomicexchange[dtype: DType, //, order: Int](
    ref cell: Atomic[Scalar[dtype]], desired: Scalar[dtype]
) -> Scalar[dtype]:
    """Replace once and return the displaced value. A relaxed failed attempt updates the observation before retrying at the requested success order."""
    ...

def atomicadd[dtype: DType, //, order: Int](ref cell: Atomic[Scalar[dtype]], delta: Scalar[dtype]) -> Scalar[dtype]:
    """One ordered atomic addition. Return the value before the addition."""
    ...

# Object identity and constructor selection are independent of the contents of a place.
# The erased read lifetime applies only where verified storage carries the actual loan.
comptime Read = ImmUnsafeAnyOrigin

def sameobject[T: AnyType](first: T, second: T) -> Bool:
    """Compare the addresses of the two live objects. Do not read their payloads."""
    ...

# The number is the selected constructor ordinal. It separates equal native parameter lists at compile time.
struct Which[number: Int](TrivialRegisterPassable):

    def __init__(out self):
        """Construct a witness for this ordinal without inspecting the payload."""
        ...
