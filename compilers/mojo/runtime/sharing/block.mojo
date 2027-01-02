# Blocks with one owner.

from std.memory.alloc import unsafe_alloc

from .form import ShownOf, shown
from .place import Deep, lend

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


trait Lent(Movable):
    """A type whose loan is not its address. A loan of one arm of a union can come from a place where no union exists, so
    the view of the union is its form."""

    comptime Read[o: ImmOrigin]: ImplicitlyCopyable & Deinitable

    @staticmethod
    def lend[o: ImmOrigin](ref[o] value: Self) -> Self.Read[o]:
        ...


struct Box[T: Movable](Lent, Deep, not Deinitable else "a defect of the compiler: a box that is not released"):
    """An arm of a union that contains the union again, in a block of its own."""

    # Only a type that contains itself has a block.
    comptime isdeep: Bool = True
    # A loan goes to the value and not to its block.
    comptime Read[o: ImmOrigin]: ImplicitlyCopyable & Deinitable = ShownOf[Self.T, o]
    var block: Pointer[Self.T, MutUntrackedOrigin]

    def __init__(out self, var value: Self.T):
        self.block = makeblock(value^)

    @always_inline
    def at[O: Origin, //](ref[O] self) -> ref[O] Self.T:
        # The box keeps its block live with the access of the loan.
        return self.block.unsafe_mut_cast[O.mut]().unsafe_origin_cast[O]()[]

    @staticmethod
    def lend[o: ImmOrigin](ref[o] value: Self) -> Self.Read[o]:
        return shown(value.at())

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


struct HookOrigin[O: Origin](ImplicitlyCopyable, Movable):
    """Name this witness before using value. A type-only use skips the constructor."""
    def __init__(out self):
        comptime assert Self.O.mut, "the drop hook receiver requires a writable origin"

    comptime value = Self.O.unsafe_mut_cast[True]()
