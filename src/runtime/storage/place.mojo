# Loans, places that Mojo does not follow, and types whose release is planned.

from std.memory import MaybeUninit
from std.atomic import Atomic, Ordering

comptime Read = ImmUnsafeAnyOrigin
comptime Change = MutUnsafeAnyOrigin
# The wildcard for a place inside something. With an exact origin Mojo refuses to move the owner later while another loan lives.
comptime Around[mutable: Bool] = UnsafeAnyOrigin[mut=mutable]


@always_inline
def lend[T: AnyType](ref place: T) -> Pointer[T, Read]:
    """A loan for reading. The wildcard keeps the owner alive as long as the loan is used."""
    # Only read access escapes through this loan.
    return Pointer(to=place).unsafe_mut_cast[False]()


@always_inline
def lendmut[T: AnyType](ref place: T) -> Pointer[T, Change]:
    """A loan for change. The shared compiler has proved that nobody else has one of this place."""
    # The shared verifier grants exclusive access until the loan ends.
    return Pointer(to=place).unsafe_mut_cast[True]()


@fieldwise_init
struct LocalAtomic[T: ImplicitlyCopyable & Deinitable](Movable):
    """A scalar whose closed type is proved unexposed."""
    var value: Self.T

    @always_inline
    def load(self) -> Self.T:
        return self.value

    @always_inline
    def store(mut self, value: Self.T):
        self.value = value


@always_inline
def lendstate[T: Movable & Deinitable](ref place: Atomic[T]) -> Pointer[Atomic[T], Change]:
    # The caller can only use the atomic operations of this cell.
    return Pointer(to=place).unsafe_mut_cast[True]()


@always_inline
def lendstate[T: ImplicitlyCopyable & Deinitable](ref place: LocalAtomic[T]) -> Pointer[LocalAtomic[T], Change]:
    # The shared type proof excludes concurrent access to a local cell.
    return Pointer(to=place).unsafe_mut_cast[True]()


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
    lendstate(cell)[].store[ordering=_order[order]](next)


@always_inline
def atomiccompare[dtype: DType, //, success: Int, failure: Int](
    ref cell: Atomic[Scalar[dtype]], var expected: Scalar[dtype], desired: Scalar[dtype]
) -> Scalar[dtype]:
    # Strong CAS leaves expected unchanged on success and replaces it on mismatch.
    _ = lendstate(cell)[].compare_exchange[
        success_ordering=_order[success], failure_ordering=_order[failure]
    ](expected, desired)
    return expected


@always_inline
def atomicexchange[dtype: DType, //, order: Int](
    ref cell: Atomic[Scalar[dtype]], desired: Scalar[dtype]
) -> Scalar[dtype]:
    var observed = cell.load[ordering=Ordering.relaxed]()
    while not lendstate(cell)[].compare_exchange[
        success_ordering=_order[order], failure_ordering=Ordering.relaxed
    ](observed, desired):
        pass
    return observed


@always_inline
def atomicadd[dtype: DType, //, order: Int](ref cell: Atomic[Scalar[dtype]], delta: Scalar[dtype]) -> Scalar[dtype]:
    return lendstate(cell)[].fetch_add[ordering=_order[order]](delta)


# The closed exposure decision permits ordinary access only on these cells.
@always_inline
def atomicload[dtype: DType, //, order: Int](cell: LocalAtomic[Scalar[dtype]]) -> Scalar[dtype]:
    return cell.load()


@always_inline
def atomicstore[dtype: DType, //, order: Int](ref cell: LocalAtomic[Scalar[dtype]], next: Scalar[dtype]):
    lendstate(cell)[].store(next)


@always_inline
def atomiccompare[dtype: DType, //, success: Int, failure: Int](
    ref cell: LocalAtomic[Scalar[dtype]], expected: Scalar[dtype], desired: Scalar[dtype]
) -> Scalar[dtype]:
    var observed = cell.load()
    if observed == expected:
        lendstate(cell)[].store(desired)
    return observed


@always_inline
def atomicexchange[dtype: DType, //, order: Int](
    ref cell: LocalAtomic[Scalar[dtype]], desired: Scalar[dtype]
) -> Scalar[dtype]:
    var observed = cell.load()
    lendstate(cell)[].store(desired)
    return observed


@always_inline
def atomicadd[dtype: DType, //, order: Int](
    ref cell: LocalAtomic[Scalar[dtype]], delta: Scalar[dtype]
) -> Scalar[dtype]:
    var observed = cell.load()
    lendstate(cell)[].store(observed + delta)
    return observed


@always_inline
def sameobject[T: AnyType](first: T, second: T) -> Bool:
    """Whether two loans are of one object."""
    return Pointer(to=first) == Pointer(to=second)


@always_inline
def lendmaybe[T: Movable](ref place: Optional[T]) -> Optional[Pointer[T, Read]]:
    """The loan of `T | null`: of what is inside, or `None`."""
    if place is None:
        return None
    return lend(place.value())


@always_inline
def copymaybe[T: Copyable](loan: Optional[Pointer[T, Read]]) -> Optional[T]:
    """The value behind a loan of `T | null`."""
    if loan is None:
        return None
    return loan.value()[].copy()


@always_inline
def placeas[S: AnyType, //, T: AnyType](ref place: S) -> ref[Around[origin_of(place).mut]] T:
    """The same object with the wildcards for its loans, as the functions of the program take it."""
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


@always_inline
def valueas[S: Movable, //, T: Movable](var value: S) -> T:
    """The same value with the wildcards for its loans."""
    # The two representations have the same verified layout.
    var result = takefrom(Pointer(to=value).unsafe_bitcast[T]()[])
    forget(value^)
    return result^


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
    def at(ref self) -> ref[Around[origin_of(self).mut]] Self.T:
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


trait Planned(Movable):
    """A type whose release has a moment in the program. `Error` is `Failure`, or `Never` if the release cannot fail."""

    comptime Error: Movable & Deinitable

    def release(deinit self) raises Self.Error:
        ...


# If one of several releases fails, the others still run, and the last error goes on.


def releasemaybe[T: Planned](var value: Optional[T]) raises T.Error:
    if value is None:
        value^.deinit_assert_empty()
        return
    var inside = value.take()
    value^.deinit_assert_empty()
    inside^.release()


def releaselist[T: Planned](var value: List[T]) raises T.Error:
    var pending: Optional[T.Error] = None
    while len(value) > 0:
        var last = value.pop()
        try:
            last^.release()
        except error:
            pending = error^
    value^.deinit_with(forget[T])
    if pending:
        raise pending.take()


def releasearray[T: Planned, count: Int](var value: Array[T, count]) raises T.Error:
    var pending: Optional[T.Error] = None
    for j in range(count):
        try:
            takefrom(value[count - 1 - j]).release()
        except error:
            pending = error^
    forget(value^)
    if pending:
        raise pending.take()
