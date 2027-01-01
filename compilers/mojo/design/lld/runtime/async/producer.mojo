# A producer transfers one item or completes. Its owner consumes its close right even if iteration never started.
# A native producer supplies one fixed movable item type with a native end.
trait Producer(Movable):
    comptime Item: Deinitable & Movable

    def next(mut self) raises Failure -> Optional[Self.Item]:
        """Advance once and transfer an item, report exhaustion, or raise the producer failure."""
        ...

    def close(deinit self, started: Bool) raises Failure:
        """Consume the source once. The started flag records whether a request began."""
        ...

# Every native sequence begins with its typed base and the driver for its full frame.
@fieldwise_init
struct Prefix[T: Movable](Movable):
    var base: Base[Self.T]
    var run: def(Address, Bool) raises Failure thin -> Optional[Address]

# Retain the concrete producer until terminal completion or explicit close.
struct Source[S: Producer](Stepped):
    var prefix: Prefix[Self.S.Item]
    var input: Keep[Self.S]

    def __init__(out self, var source: Self.S):
        """Initialize the typed prefix and transfer the unopened source into its live slot."""
        ...

    def step(mut self) raises Failure -> Step:
        """Mark the first request before calling next. Transfer one item to the base or consume the producer on exhaustion, close or failure."""
        ...

def drive[S: Producer](at: Address, closing: Bool) raises Failure -> Optional[Address]:
    """Select the typed request or consuming close for this source, returning no continuation after close."""
    ...

# Hold the address of a source whose item type equals T until handoff.
struct NativeSequence[T: Deinitable & Movable](Movable, not Deinitable else "a native source must be handed off"):
    var at: Address

    def __init__[S: Producer](out self, var source: S):
        """Check item type equality before installing the source frame."""
        ...

    def leave(deinit self) -> Address:
        """Transfer sole responsibility for the frame to the caller."""
        ...

def nextnative[T: Movable](at: Address) raises Failure -> Optional[Address]:
    """Read the matching driver from the prefix and request the next item from the entire frame."""
    ...

def endnative[T: Movable](at: Address) raises Failure:
    """Consume the source via the closing branch of its matching driver."""
    ...

# The sequence handle and selected executor define the consuming loop protocol.
trait Walking(Movable):
    comptime T: Movable
    comptime Executor: AnyType

    def __init__(out self, at: Address):
        """Restore the sole handle from a live continuation address."""
        ...

    def next(deinit self, loop: Self.Executor) raises Failure -> Optional[Address]:
        """Consume this handle and give back a continuation only if an item is available."""
        ...

    def release(deinit self, loop: Self.Executor) raises Failure:
        """Close and retire this handle on its executor."""
        ...

    def consume[Visit: def(Self.Executor, var Self.T) -> Bool](
        deinit self, loop: Self.Executor, visit: Visit, mut stopped: Bool,
    ) raises Failure:
        """Visit each item once. Record an early stop and consume the remainder of the sequence on that path."""
        ...

# The erased visitor address remains live for this synchronous dispatch only.
comptime VisitorContext = Pointer[NoneType, Read]

def deliver[E: AnyType, T: Movable, F: def(E, var T) -> Bool](
    at: VisitorContext, loop: E, var item: T,
) -> Bool:
    """Recover only the matching visitor and move the current item into its call."""
    ...

def dispatch[S: Walking, origin: ImmOrigin](
    var source: S, loop: S.Executor, at: Pointer[NoneType, origin],
    send: def(VisitorContext, S.Executor, var S.T) thin -> Bool, mut stopped: Bool,
) raises Failure:
    """Bind the callback and its lifetime to this traversal. Do not retain the visitor after return."""
    ...

def walk[S: Walking, F: def(S.Executor, var S.T) -> Bool](
    var source: S, loop: S.Executor, visit: F, mut stopped: Bool,
) raises Failure:
    """Pass a synchronous visitor through dispatch and preserve its stop decision."""
    ...

def requests[S: Walking, F: def(S.Executor, var S.T) -> Bool](
    var source: S, loop: S.Executor, visit: F, mut stopped: Bool,
) raises Failure:
    """For each continuation restore the handle before consuming its item. On refusal mark stopped and release the restored handle once."""
    ...
