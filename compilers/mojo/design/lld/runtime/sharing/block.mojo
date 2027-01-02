# LLD. The active release step owns the address. A queued continuation keeps the
# storage stable through its final use. No address can outlive that obligation.
comptime Address = Pointer[NoneType, MutUntrackedOrigin]

def addressof[T: AnyType](ref place: T) -> Address:
    """Erase the type of a stable place held exclusively by the release plan. The selected step retains its type and live parts."""
    ...

def placeat[T: AnyType](at: Address) -> ref[MutUntrackedOrigin] T:
    """Restore only the step's matching T at the original alignment and address. Access only parts still live in this step."""
    ...

def makeblock[T: Movable](var value: T) -> Pointer[T, MutUntrackedOrigin]:
    """Transfer into exactly one initialized allocation of T. Return sole ownership of the allocation and payload."""
    ...

def freeblock[T: AnyType](at: Pointer[T, MutUntrackedOrigin]):
    """Free a uniquely owned allocation once after its payload has been taken or ended and its last loan is over."""
    ...

comptime ReleaseAction[E: AnyType] = def(mut Releases[E], E) raises Failure thin -> None


struct HookOrigin[O: Origin](ImplicitlyCopyable, Movable):
    """Name this witness before using value. A type-only use skips the constructor."""
    def __init__(out self):
        """At instantiation require O.mut, or diagnose the drop hook receiver."""
        ...

    comptime value = Self.O.unsafe_mut_cast[True]()


@fieldwise_init
struct ReleasePayload[T: AnyType](ImplicitlyCopyable, Movable):
    """The exact type of the next place. No value is read or stored."""
    pass


def payloadtype[T: AnyType](ref value: T) -> ReleasePayload[T]:
    """Bind the exact stored type and its loan origins without reading the place."""
    ...

def elementtype[T: Movable](ref values: List[T]) -> ReleasePayload[T]:
    """Bind the element type with all its origins. Do not inspect any element or open an absent value."""
    ...

def elementtype[T: Movable, count: Int](ref values: Array[T, count]) -> ReleasePayload[T]:
    """Bind the element type with all its origins. Do not inspect any element or open an absent value."""
    ...

def elementtype[T: Movable](ref value: Optional[T]) -> ReleasePayload[T]:
    """Bind the element type with all its origins. Do not inspect any element or open an absent value."""
    ...

def elementtype[T: Movable](ref value: Box[T]) -> ReleasePayload[T]:
    """Bind the element type with all its origins. Do not inspect any element or open an absent value."""
    ...

def boxedtype[T: Movable](ref value: Optional[Box[T]]) -> ReleasePayload[T]:
    """Select the payload inside the optional box without inspecting it."""
    ...

def stepbox[E: AnyType, T: Movable](ref box: Box[T], mut releases: Releases[E], step: ReleaseAction[E]):
    """Save the free below the typed payload continuation so failure cannot skip it."""
    ...

def stepblock[E: AnyType](object: Pointer[NoneType, _], mut releases: Releases[E]):
    """Queue only the free of a block whose remaining payload is handled separately."""
    ...

def stepobject[E: AnyType](object: Pointer[NoneType, _], mut releases: Releases[E], step: ReleaseAction[E]):
    """Save the free and then the typed payload step. Run both on failure."""
    ...

def stepmaybe[E: AnyType, T: Movable](ref place: Optional[T], mut releases: Releases[E], step: ReleaseAction[E]):
    """Queue a present value exactly once and retain the optional until the child finishes."""
    ...

def stepmaybebox[E: AnyType, T: Movable](ref place: Optional[Box[T]], mut releases: Releases[E], step: ReleaseAction[E]):
    """Transfer both obligations of a present box to stepbox."""
    ...

def steplist[E: AnyType, T: Movable](ref list: List[T], mut releases: Releases[E], step: ReleaseAction[E]):
    """Save the live prefix cursor below the last live child. Release storage only at zero."""
    ...

def steparray[E: AnyType, T: Movable, count: Int](ref array: Array[T, count], mut releases: Releases[E], step: ReleaseAction[E]):
    """Queue in increasing index order for consumption from last to first."""
    ...

# The last pushed entry runs next. A continuation keeps every pending address live.
# A single erased allocation retains the concrete destructor chosen at creation.
struct Block(Movable):
    var at: Address
    var drop: def(Address) thin -> None

    def __init__[T: Deinitable & Movable](out self, var value: T):
        """Transfer one live T and record the matching destructor before exposing its address."""
        ...

    def __deinit__(deinit self):
        """Invoke the registered concrete destructor once with the owned address."""
        ...

def dropped[T: Deinitable & Movable](at: Address):
    """Deinitialize a live T and then free its unique block."""
    ...

# Hold the stable allocation of one recursive arm. Its owner must consume the box explicitly.
struct Box[T: Movable](Movable, not Deinitable else "a defect of the compiler: a box that is not released"):
    var block: Pointer[Self.T, MutUntrackedOrigin]

    def __init__(out self, var value: Self.T):
        """Transfer the only value to a freshly owned block."""
        ...

    def at[O: Origin, //](ref[O] self) -> ref[O] Self.T:
        """Borrow the live payload with exactly the origin and access of the box."""
        ...

    def take(deinit self) -> Self.T:
        """Move out the value, free the empty block and return the new owner."""
        ...

def lendmaybebox[T: Movable, //, O: ImmOrigin](ref[O] place: Optional[Box[T]]) -> Optional[Pointer[T, O]]:
    """Preserve absence or return a read loan of the payload with the enclosing optional's lifetime."""
    ...

# The address and its specialized thin function identify the next live part.
struct ReleaseEntry[E: AnyType](ImplicitlyCopyable, Movable):
    var at: Address
    var step: ReleaseAction[Self.E]
    var part: UInt32

    def __init__(out self, at: Address, step: ReleaseAction[Self.E], part: UInt32):
        """Keep the function with the stable address. The cursor names the remaining work."""
        ...

struct Releases[E: AnyType](Movable):
    var entries: List[ReleaseEntry[Self.E]]
    var at: Address
    var scheduled: Bool
    var part: UInt32
    var pending: Optional[Failure]

    def __init__(out self, at: Address, step: ReleaseAction[Self.E]):
        """Store the initial callback at part zero on the list. No failure is pending."""
        ...

    def into(mut self, at: Address, step: ReleaseAction[Self.E]):
        """Reuse the active slot on the first descent. Append every subsequent payload."""
        ...

    def again(mut self, part: UInt32):
        """Retain the top entry for the next part before enqueueing children."""
        ...

    def run(mut self, executor: Self.E) raises Failure:
        """Run the active step, then resume in reverse order until empty. Keep the last failure."""
        ...
