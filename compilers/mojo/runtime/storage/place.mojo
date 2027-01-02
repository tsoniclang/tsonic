# Loans, places that Mojo does not follow, and types whose release is planned.

from std.collections.string.string_span import get_static_string
from std.ffi import _get_global
from std.builtin.rebind import downcast
from std.memory import MaybeUninit, OwnedPointer
from std.atomic import Atomic, Ordering

# The empty origin set contains no place. Changing its mutability grants access to nothing.
comptime EmptyChange = origin_of().unsafe_mut_cast[True]()

comptime Read = ImmUnsafeAnyOrigin


@always_inline
def lend[T: AnyType, //, O: ImmOrigin](ref[O] place: T) -> Pointer[T, O]:
    """Read through the origin of the borrowed place."""
    return Pointer(to=place)


@always_inline
def within[O: ImmOrigin, T: AnyType, P: ImmOrigin](ref[P] place: T) -> Pointer[T, O]:
    """Shared proves that the owners of O keep this interior place live and stable."""
    return Pointer(to=place).unsafe_origin_cast[O]()


@always_inline
def withinmut[O: MutOrigin, T: AnyType, P: MutOrigin](ref[P] place: T) -> Pointer[T, O]:
    """Shared grants the stable projection of the exact mutable owners of O."""
    return Pointer(to=place).unsafe_origin_cast[O]()


@always_inline
def withintext[O: ImmOrigin](text: StringSpan) -> StringSpan[O]:
    """Only the same valid UTF-8 bytes kept stable by the proven owners of O may use this read origin."""
    return StringSpan(unsafe_from_utf8=text.as_bytes().unsafe_origin_cast[O]())


def _makeconstant[T: Movable, make: def() thin -> T]() -> Optional[Pointer[NoneType, MutUntrackedOrigin]]:
    var owner = OwnedPointer[T](init_with=lambda (): make())
    return owner^.unsafe_take_allocation().unsafe_leak().unsafe_bitcast[NoneType]()


def _keepconstant(place: Optional[Pointer[NoneType, MutUntrackedOrigin]]):
    # Another thread can read a constant while the process ends.
    pass


def constantplace[T: Movable, name: StaticString, make: def() thin -> T]() -> Pointer[T, ImmStaticOrigin]:
    # A key that the compiler joins is otherwise built on the heap at every access.
    var slot = _get_global[get_static_string[name](), _makeconstant[T, make], _keepconstant]()
    ref value = slot.value().unsafe_bitcast[T]()[]
    # _keepconstant retains the published allocation for the entire process.
    return lend(value).unsafe_origin_cast[ImmStaticOrigin]()


@always_inline
def lendmut[T: AnyType, //, O: MutOrigin](ref[O] place: T) -> Pointer[T, O]:
    """Use the mutable origin granted for this place."""
    return Pointer(to=place)


@always_inline
def _lendstate[T: Movable & Deinitable, //, O: Origin](ref[O] place: Atomic[T]) -> type_of(Pointer(to=place).unsafe_mut_cast[True]()):
    # The caller can only use the atomic operations of this cell.
    return Pointer(to=place).unsafe_mut_cast[True]()


# The executor of a caller in the form that the called function wants: the executor itself, or nothing.
@always_inline
def callerfor[Have: AnyType, o: ImmOrigin, //, Want: AnyType](ref[o] caller: Have) -> ref[o] Want:
    comptime if Want == Have:
        return rebind[Want](caller)
    else:
        comptime assert Want == NoneType, "the called function needs an executor that its caller does not have"
        # A NoneType has no bytes, so nothing is read at the place.
        return Pointer(to=caller).unsafe_bitcast[Want]()[]


trait Deep:
    comptime isdeep: Bool


def deep[T: AnyType]() -> Bool:
    """Whether a value of the type can have any depth."""
    comptime if conforms_to(T, Deinitable):
        return False
    elif conforms_to(T, Deep):
        return downcast[T, Deep].isdeep
    elif conforms_to(T, Iterable):
        return deep[downcast[T, Iterable].IteratorType[ImmStaticOrigin].Element]()
    else:
        return False


@fieldwise_init
struct Interior[T: Movable](Movable, Deep, Deinitable where conforms_to(T, Deinitable)):
    comptime isdeep: Bool = deep[Self.T]()
    var value: Self.T

    @always_inline
    def opencell(deinit self) -> Self.T:
        return self.value^


@always_inline
def _lendinterior[T: Movable, //, O: Origin](ref[O] cell: Interior[T]) -> type_of(Pointer(to=cell.value).unsafe_mut_cast[True]()):
    # The author of the raw access excludes conflicting grants until the last use.
    return Pointer(to=cell.value).unsafe_mut_cast[True]()


# The shared order codes are not the numbers used by std.atomic.
comptime _order[code: Int] = (
    Ordering.relaxed if code == 0 else
    Ordering.acquire if code == 1 else
    Ordering.release if code == 2 else
    Ordering.acquire_release if code == 3 else Ordering.sequential
)


@always_inline
def atomicload[dtype: DType, //, order: Int](cell: Atomic[Scalar[dtype]]) -> Scalar[dtype]:
    return cell.load[ordering=_order[order]]()


@always_inline
def atomicstore[dtype: DType, //, order: Int](ref cell: Atomic[Scalar[dtype]], next: Scalar[dtype]):
    _lendstate(cell)[].store[ordering=_order[order]](next)


@always_inline
def atomiccompare[dtype: DType, //, success: Int, failure: Int](
    ref cell: Atomic[Scalar[dtype]], var expected: Scalar[dtype], desired: Scalar[dtype]
) -> Scalar[dtype]:
    # Strong CAS leaves expected unchanged on success and replaces it on mismatch.
    _ = _lendstate(cell)[].compare_exchange[
        success_ordering=_order[success], failure_ordering=_order[failure]
    ](expected, desired)
    return expected


@always_inline
def atomicexchange[dtype: DType, //, order: Int](
    ref cell: Atomic[Scalar[dtype]], desired: Scalar[dtype]
) -> Scalar[dtype]:
    var observed = cell.load[ordering=Ordering.relaxed]()
    while not _lendstate(cell)[].compare_exchange[
        success_ordering=_order[order], failure_ordering=Ordering.relaxed
    ](observed, desired):
        pass
    return observed


@always_inline
def atomicadd[dtype: DType, //, order: Int](ref cell: Atomic[Scalar[dtype]], delta: Scalar[dtype]) -> Scalar[dtype]:
    return _lendstate(cell)[].fetch_add[ordering=_order[order]](delta)


@always_inline
def sameobject[T: AnyType](first: T, second: T) -> Bool:
    """Whether two loans are of one object."""
    return Pointer(to=first) == Pointer(to=second)


@always_inline
def lendmaybe[T: Movable, //, O: ImmOrigin](ref[O] place: Optional[T]) -> Optional[Pointer[T, O]]:
    """The loan of `T | null`: of what is inside, or `None`."""
    if place is None:
        return None
    return within[O](place.value())


@always_inline
def copymaybe[T: Copyable, //, O: ImmOrigin](loan: Optional[Pointer[T, O]]) -> Optional[T]:
    """The value behind a loan of `T | null`."""
    if loan is None:
        return None
    return loan.value()[].copy()


@always_inline
def placeas[S: AnyType, O: Origin, //, T: AnyType](ref[O] place: S) -> ref[O] T:
    """The same storage with its selected type, access and origin."""
    # The verifier supplies the same storage layout for both views.
    return Pointer(to=place).unsafe_bitcast[T]()[]


@always_inline
def takefrom[T: Movable](ref place: T) -> T:
    """Moves the value out. Mojo does not know that the place is empty now."""
    # A move marks the source vacant until it is filled again.
    return Pointer(to=place).unsafe_mut_cast[True]().unsafe_origin_cast[MutUnsafeUntrackedOrigin]().unsafe_take_pointee()


@always_inline
def fillplace[T: Movable](ref place: T, var value: T):
    """Stores a value in an empty place. Nothing is released."""
    # Only a vacant place receives a transferred value.
    Pointer(to=place).unsafe_mut_cast[True]().unsafe_origin_cast[MutUnsafeUntrackedOrigin]().unsafe_write(value^)


@always_inline
def exchangeplace[T: Movable](ref place: T, var value: T) -> T:
    """`replace(place, value)`: the old value is the result."""
    var old = takefrom(place)
    fillplace(place, value^)
    return old^


@always_inline
def takeoption[T: Movable](var value: Optional[T]) -> T:
    """The value in an optional that has one. The optional ends."""
    # The selected present arm contains exactly one value.
    var inside = value.take()
    value^.deinit_assert_empty()
    return inside^


@always_inline
def endvalue[T: Deinitable & Movable](var value: T):
    """Ends the value here. In the function that owns it, a loan with a wildcard that is used later would keep it."""
    pass


def forget[T: Movable](var value: T):
    """The end of a value whose parts are gone already."""
    # Planned cleanup has already consumed the contents.
    MaybeUninit(value^).unsafe_forget()


struct Which[number: Int](TrivialRegisterPassable):
    """Names one of several constructors of a class."""

    @always_inline
    def __init__(out self):
        pass


struct Space[T: Movable](Movable):
    """The storage of a variable that is empty on some ways. The generated code knows when, and releases. It moves only with the frame
    that contains it, and that is before something is in it."""

    var value: MaybeUninit[Self.T]

    @always_inline
    def __init__(out self):
        self.value = MaybeUninit[Self.T]()

    @always_inline
    def __init__(out self, *, deinit move: Self):
        self.value = MaybeUninit[Self.T]()
        # Moving the slot leaves the source shell empty.
        move.value^.unsafe_forget()

    @always_inline
    def __deinit__(deinit self):
        # The generated cleanup has already handled any live payload.
        self.value^.unsafe_forget()

    @always_inline
    def at[O: Origin, //](ref[O] self) -> ref[O] Self.T:
        # The current control path has initialized this slot.
        return Pointer(to=self.value.unsafe_assume_init())[]

    @always_inline
    def fill(mut self, var value: Self.T):
        # The previous value has left this slot before initialization.
        self.value.unsafe_write(value^)

    @always_inline
    def take(mut self) -> Self.T:
        # The owning path transfers this live slot only once.
        return self.value.unsafe_ptr().unsafe_take_pointee()
