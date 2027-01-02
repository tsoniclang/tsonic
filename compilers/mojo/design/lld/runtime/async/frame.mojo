# HLD 05 §§5 and 6. A root may carry an owner wake without a package
# registration. Detach that borrowed address on every revoke before
# cancelling any source, even on takeover. Keep the close chain's
# prohibition on registered frames and reject a registered child.
# The owner of a retained task releases it even on a failed poll or end.
def _revoke[E: AnyType](at: Address, loop: E, cancel: Bool) raises Failure:
    """Clear the wake first. Take any registration, invalidate its root, then retire its rights once."""
    ...

# Suspended.drop knows its result type. Head.answered means a response
# is available, including a failed start for which the task has already
# closed. It does not prove occupancy. The generated drop checks
# Base.value.there(). The hand-written Call fixture must also distinguish
# an empty failure from a present value and reject a missing success.

# A step can take over a new branch whose leaf already received a
# delivery under its old registration. Descend again in the same poll.
# Return pending only at an unanswered leaf. Propagate each answer to
# its waiter once, taking the link before the waiter runs.
def pollframe[E: AnyType](root: Address, loop: E, step: StepFrame[E]) -> Bool:
    ...

# The owner alone advances a frame. The answer, result occupancy, active child and notification rights are separate facts.
# Stable frame address while the selected owner has the right to step or close it.
comptime FrameRef = Pointer[NoneType, MutUnsafeAnyOrigin]

# The generated plan has already consumed every arm needing an explicit end.
trait Leaving(Movable):

    def leave(deinit self):
        """Retire only the residual representation after planned cleanup."""
        ...

# Represent occupancy explicitly, including a present value whose type is NoneType.
struct Keep[T: Movable](Movable):
    var value: Optional[Held[Self.T]]

    def __init__(out self):
        """Start vacant."""
        ...

    def __init__(out self, var item: Self.T):
        """Start occupied with the transferred item and its exact origins."""
        ...

    def __deinit__(deinit self):
        """Retire permitted residual storage and assert the slot is empty."""
        ...

    def there(self) -> Bool:
        """Check actual occupancy independently of delivery status."""
        ...

    def empty(mut self):
        """End a native occupant or leave an already processed union. All other planned occupants must have been taken."""
        ...

    def at(ref self) -> ref[origin_of(self.value.value().value)] Self.T:
        """Borrow a present value at its actual lifetime until the last use before replacement."""
        ...

    def fill(mut self, var value: Self.T):
        """Retire the permitted previous contents before installing one new value."""
        ...

    def take(mut self) -> Self.T:
        """Transfer the live value once and leave an empty slot."""
        ...

# An absent optional also represents vacant storage after its planned end.
struct KeepMaybe[T: Movable](Movable):
    var value: Optional[Self.T]

    def __init__(out self):
        """Begin absent."""
        ...

    def __deinit__(deinit self):
        """Require that generated cleanup has already claimed any planned payload."""
        ...

    def there(self) -> Bool:
        """Test presence of a payload."""
        ...

    def empty(mut self):
        """Assert vacancy before reusing the optional representation."""
        ...

    def at(ref self) -> ref[self.value] Optional[Self.T]:
        """Preserve the lifetime of the optional slot itself, including when absent."""
        ...

    def fill(mut self, var value: Optional[Self.T]):
        """Install the supplied optional only after the previous payload has left."""
        ...

    def take(mut self) -> Optional[Self.T]:
        """Transfer the current optional and reset to absence."""
        ...

# Borrow a notification from the current owner only. Revoke it before handoff or close.
@fieldwise_init
struct Wake(ImplicitlyCopyable, TrivialRegisterPassable):
    var at: Address
    var send: def(Address) raises Failure thin -> None

# All frames have this common prefix. Keep control state, links, registration, answer and pending failure distinct.
struct Head(Movable):
    var number: UInt32
    var independent: Bool
    var state: UInt32
    var answered: Bool
    var ended: Bool
    var closing: Bool
    var resume_close: Bool
    var inner: Optional[Address]
    var waiter: Optional[Address]
    var wake: Optional[Wake]
    var registration: Optional[Block]
    var rejecting: Bool
    var failure: Optional[Failure]

    def __init__(out self):
        """Start without a linked child, answer, error, waiter or external registration."""
        ...

    def end_child(mut self) raises Failure:
        """Consume the recorded child failure at the selected end after the close chain has taken the child."""
        ...

# One transition outcome distinguishes waiting, yielding and termination.
comptime Step = UInt8

# Suspend until the owner observes a new answer.
comptime stepwaits = Step(0)

# A sequence has one item available for transfer.
comptime stepitem = Step(1)

# No further transition produces another item.
comptime stepends = Step(2)

# A typed result or item slot follows the common head. Only actual occupancy authorizes a take.
struct Base[T: Movable](Movable):
    var head: Head
    var value: Keep[Self.T]

    def __init__(out self):
        """Initialize a fresh head and a vacant value slot."""
        ...

    def completed(mut self, var value: Self.T) -> Step:
        """Store the owned result before returning the terminal step."""
        ...

# A cold input record starts with the initial head and owns no child.
trait Unopened(Movable):
    comptime Executor: AnyType

    def start(deinit self, loop: Self.Executor) -> Address:
        """Consume the inputs to start one activation on the selected executor."""
        ...

# A synchronous sequence starts with its typed Base.
trait Stepped(Deinitable, Movable):

    def step(mut self) raises Failure -> Step:
        """Advance once, publishing the item before a yield."""
        ...

# The executor and step input belong to the selected frame type.
trait Suspended(Deinitable, Movable):
    comptime Executor: AnyType
    comptime StepInput: AnyType

    def step(mut self, loop: Self.StepInput) raises Failure -> Step:
        """Run only the current continuation. The owner poll resumes a waiting parent."""
        ...

    def close(mut self, loop: Self.StepInput) raises Failure:
        """Run the terminal suffix once after a normal step or child failure."""
        ...

    def drop(mut self, loop: Self.Executor) raises Failure:
        """End an unclaimed planned result only when its slot actually contains a value."""
        ...

def headat(at: Address) -> ref[MutUntrackedOrigin] Head:
    """Restore the common prefix of a stable live activation owned by the current operation."""
    ...

def framecell[F: Movable](mut slot: Space[F]) -> Pointer[F, MutUnsafeAnyOrigin]:
    """Project storage granted by the containment plan. End the previous occupant before the site is reused."""
    ...

def makeframe[F: Movable](
    var frame: F, number: UInt32, slot: Optional[Pointer[F, MutUnsafeAnyOrigin]] = None,
) -> Address:
    """Install the complete activation in provided empty storage or a new owned block. Record the selected frame number before exposure."""
    ...

def freeframe[F: Deinitable & Movable](at: Address):
    """Destroy the completed frame and free only storage owned by that frame."""
    ...

def requestcell[F: Movable](mut slot: Space[F]) -> Address:
    """Hand an empty caller-owned slot to a request without transferring the backing allocation."""
    ...

def storedcell[F: Movable](cell: Optional[Address]) -> Optional[Pointer[F, MutUnsafeAnyOrigin]]:
    """Restore a supplied slot at the matching frame type or preserve absence."""
    ...

def takeinputs[F: Unopened](home: FrameRef) -> F:
    """Transfer the unopened input record exactly once and retire its previous home."""
    ...

def requestframe[F: Unopened](home: FrameRef, loop: F.Executor) -> Address:
    """Start an unopened record or retain the existing activation for this request."""
    ...

def finishround(mut outcome: Optional[Failure]) raises Failure:
    """Propagate a pending failure only after completing this round's cleanup."""
    ...

def beginsequence[F: Stepped](home: FrameRef):
    """Initialize the sequence at its first suspension without consuming an item."""
    ...

def runframe[F: Suspended](home: FrameRef, loop: F.StepInput):
    """Record the outcome of a single typed step. A failure must reach the terminal cleanup before it is delivered."""
    ...

def closeframe[F: Suspended](home: FrameRef, loop: F.Executor) raises Failure:
    """Consume the remaining typed cleanup, including an untaken result if present."""
    ...

# The address and selected executor identify the step of the matching concrete frame.
comptime StepFrame[E: AnyType] = def(Address, E) thin -> None

# The matching close consumes the frame and can propagate cleanup failure.
comptime CloseFrame[E: AnyType] = def(Address, E) raises Failure thin -> None

def endframe[E: AnyType](home: FrameRef, loop: E, close: CloseFrame[E]) raises Failure:
    """Revoke the current registration before closing its chain. Keep the last failure after all required cleanup."""
    ...

def waits(mut head: Head, state: UInt32) -> Bool:
    """An answered child continues synchronously. Otherwise attach one waiter and save the parent's continuation state after takeover."""
    ...

def asks[E: AnyType](mut head: Head, at: Address, loop: E, step: StepFrame[E]):
    """Attach a sequence for the next request, clear the previous answer and invoke its selected step."""
    ...

def freeended[E: AnyType, //, F: Deinitable & Movable = NoneType](at: Address, loop: E, close: CloseFrame[E]):
    """Retire a completed activation only after its result or failure has been consumed."""
    ...

def taketask[E: AnyType, //, T: Movable, F: Deinitable & Movable = NoneType](
    at: Address, loop: E, close: CloseFrame[E],
) raises Failure -> T:
    """Take the single answer, dispose of the finished activation and propagate the recorded failure when present."""
    ...

def received[E: AnyType, //, T: Movable, F: Deinitable & Movable = NoneType](
    mut head: Head, loop: E, close: CloseFrame[E],
) raises Failure -> T:
    """Consume the waiting parent's child link before transferring the completed task result."""
    ...

def arrived[E: AnyType](mut head: Head, loop: E, close: CloseFrame[E]) raises Failure -> Optional[Address]:
    """Consume one child answer. Preserve the sequence for a yielded item and retire it on failure or termination."""
    ...

def takeitem[T: Movable](at: Address) -> T:
    """Move the current item from a present slot once."""
    ...

# Own a running activation or its untaken answer until handoff or consuming release.
struct Task[T: Movable](Movable, not Deinitable else "a defect of the compiler: a task that is not closed"):
    var at: Address

    def __init__(out self, at: Address):
        """Adopt an existing live frame without starting a second activation."""
        ...

    def leave(deinit self) -> Address:
        """Transfer sole ownership of the address."""
        ...

    def unclaimed(self) -> Bool:
        """Test for a pending answer with no registration."""
        ...

    def takeover[E: AnyType](deinit self, loop: E, close: CloseFrame[E]) -> Address:
        """Revoke the old owner's rights before transfer. Rejection becomes a recorded terminal answer."""
        ...

    def attach[E: AnyType](
        deinit self, mut head: Head, state: UInt32, loop: E, close: CloseFrame[E], resume_close: Bool = False,
    ) -> Bool:
        """Install a single child and retain its selected close convention until delivery."""
        ...

    def refused[E: AnyType](deinit self, loop: E, close: CloseFrame[E], var failure: Failure) -> Self:
        """Close a rejected activation and keep its resulting error for delivery."""
        ...

    def release[E: AnyType](deinit self, loop: E, close: CloseFrame[E]) raises Failure:
        """Revoke and close all unclaimed work through endframe."""
        ...

def ready_task[T: Movable](var value: T, number: UInt32) -> Task[T]:
    """Create a completed task owning only its success value."""
    ...

def failed_task[T: Movable](var failure: Failure, number: UInt32) -> Task[T]:
    """Store a completed failure without fabricating a value."""
    ...

def start_task[F: Suspended, //, T: Movable](
    var frame: F, number: UInt32, loop: F.StepInput,
) -> Task[T]:
    """Install the entire activation before running its eager first step."""
    ...

# Each request transfers the handle until an item, terminal answer or failure arrives.
struct AsyncSequence[T: Movable](Movable, not Deinitable else "a defect of the compiler: a sequence that is not closed"):
    var at: Address

    def __init__(out self, at: Address):
        """Adopt a live sequence activation."""
        ...

    def leave(deinit self) -> Address:
        """Transfer the single request or close right."""
        ...

    def release[E: AnyType](deinit self, loop: E, close: CloseFrame[E]) raises Failure:
        """Close on the supplied executor exactly once."""
        ...

def nextitem[F: Stepped](home: FrameRef) raises Failure -> Optional[Address]:
    """Advance a synchronous frame until an item or terminal result. Retire the frame on exhaustion or error."""
    ...

def nextitemlooped[F: Suspended](home: FrameRef, loop: F.StepInput) raises Failure -> Optional[Address]:
    """Advance a sequence with the selected step input and preserve the frame only for a yielded item."""
    ...

def endsequence[F: Stepped](home: FrameRef) raises Failure:
    """Consume a synchronous sequence even when it never yielded."""
    ...

def endsequencelooped[F: Suspended](home: FrameRef, loop: F.Executor) raises Failure:
    """Close a suspended sequence with the selected executor."""
    ...

# The owner may receive a notification after a wait was revoked. No stale frame address may be used.
struct Delivery(Movable):
    var active: Optional[Address]
    var failure: Optional[Failure]

    def __init__(out self):
        """Start without an installed waiter."""
        ...

    def accept(mut self, var result: Optional[Failure]) raises Failure:
        """Consume the delivery for the current waiter only, recording an answer or its failure before waking the owner."""
        ...

# Keep one installed source and its unique stop right while suspended.
struct Subscription[E: AnyType, S: Movable](Suspended):
    comptime Executor = Self.E
    comptime StepInput = Self.E
    var base: Base[NoneType]
    var delivery: ArcPointer[Delivery]
    var stop: Keep[Self.S]
    var retire: def(var Self.S, Self.E, Bool) raises Failure thin -> None

    def __init__(
        out self, var delivery: ArcPointer[Delivery], var stop: Self.S,
        retire: def(var Self.S, Self.E, Bool) raises Failure thin -> None,
    ):
        """Install the activation and callbacks before the first subscription step."""
        ...

    def step(mut self, loop: Self.Executor) raises Failure -> Step:
        """Drive installation and cancellation through the single owned stop right."""
        ...

def subscribed[E: AnyType, S: Movable](
    number: UInt32, delivery: ArcPointer[Delivery], var stop: S,
    retire: def(var S, E, Bool) raises Failure thin -> None,
) -> Task[NoneType]:
    """Create one subscribed task and transfer the matching callbacks and payload into it."""
    ...

# Both checked callbacks share the owner's cell. Active is present only until revocation.
struct Root(Movable):
    var active: Optional[Address]
    var retained: Bool

    def __init__(out self, retained: Bool):
        """Record retention policy and start without an active frame."""
        ...

def rootrights[E: AnyType, W: Movable, S: Movable](
    root: ArcPointer[Root], var wake: W, notify: def(W) raises Failure thin -> None,
    dropwake: def(var W) raises Failure thin -> None, dropstop: def(var S, E, Bool) raises Failure thin -> None,
) -> _Rights[E, W, S]:
    """Pair the signal, stop and drop operations with the exact executor before publication."""
    ...

def retainroot[E: AnyType, W: Movable, S: Movable, T: Movable](
    var task: Task[T], var rights: _Rights[E, W, S], var stop: S,
) -> Task[T]:
    """Keep the stop right with the task and publish its borrowed owner wake."""
    ...

def backgroundroot[E: AnyType, W: Movable, S: Movable](
    at: Address, var rights: _Rights[E, W, S], var stop: S,
) -> S:
    """Install the root and return the stop right to the background owner."""
    ...

def pollroot[E: AnyType](root: ArcPointer[Root], loop: E, step: StepFrame[E]) raises Failure -> Optional[Bool]:
    """Ignore inactive roots, preserve a pending registration and report an unretained failure only once."""
    ...

def endroot[E: AnyType](root: ArcPointer[Root], loop: E, close: CloseFrame[E]) raises Failure:
    """Revoke before cleanup. Leave a retained task to its owner and close an unretained chain even when the answer failed."""
    ...
