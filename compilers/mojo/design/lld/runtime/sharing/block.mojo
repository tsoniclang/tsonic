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

def stepbox[T: Movable](ref box: Box[T], mut releases: Releases, step: UInt32):
    """Schedule the free below the payload step. The box has given up both obligations even if the payload end fails."""
    ...

def stepblock(object: Pointer[NoneType, _], mut releases: Releases, step: UInt32):
    """Transfer one obligation for the allocation to the stack. Zero frees an empty block, any other step processes a live payload."""
    ...

def stepobject(object: Pointer[NoneType, _], mut releases: Releases, step: UInt32):
    """Push the free first and the payload second. Run both, including after a failure."""
    ...

def stepmaybe[T: Movable](ref place: Optional[T], mut releases: Releases, step: UInt32):
    """Enqueue only a present payload, once, while the optional remains in place."""
    ...

def stepmaybebox[T: Movable](ref place: Optional[Box[T]], mut releases: Releases, step: UInt32):
    """Only a present box transfers its payload and free obligations to stepbox."""
    ...

def steplist[T: Movable](ref list: List[T], mut releases: Releases, step: UInt32):
    """Part zero starts at the length. On resumption part minus one is the live prefix length. Save the continuation below the last live element, then free the list only at prefix length zero."""
    ...

def steparray[T: Movable, count: Int](ref array: Array[T, count], mut releases: Releases, step: UInt32):
    """Queue each element in increasing index order, so consumption runs from last to first. The array remains stable throughout."""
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

# The address and step identify the remaining typed operation. Part selects the next live portion.
struct ReleaseEntry(ImplicitlyCopyable, Movable):
    var at: Address
    var step: UInt32
    var part: UInt32

    def __init__(out self, at: Address, step: UInt32, part: UInt32):
        """Save a stable address and cursor together. Step zero denotes a pending free."""
        ...

# One current step, its LIFO continuations and the last observed failure.
struct Releases(Movable):
    var entries: List[ReleaseEntry]
    var at: Address
    var step: UInt32
    var part: UInt32
    var pending: Optional[Failure]

    def __init__(out self, at: Address, step: UInt32):
        """Start at part zero with empty continuations and no pending error."""
        ...

    def into(mut self, at: Address, step: UInt32):
        """Queue a newly owned step at its first part."""
        ...

    def again(mut self, part: UInt32):
        """Save the current address and step with the next part before scheduling a child."""
        ...

    def advance(mut self) -> Bool:
        """Consume queued frees, then install the next typed entry if any. Return false only on exhaustion."""
        ...

    def fail(mut self, var failure: Failure):
        """Retain the latest error and continue releasing remaining entries."""
        ...

    def finish(mut self) raises Failure:
        """Once the queue is exhausted, propagate the saved failure once if present."""
        ...
