# The frame of a body that waits, and what the program holds of it: a task or a sequence. The generated structs have the fields.

from std.memory import ArcPointer
from std.memory.alloc import unsafe_alloc
from std.os import abort

from .block import Address, Block, addressof, placeat
from .end import Called, Raised, raised
from .fault import Failure
from .place import Space
from .task import Held

# Keep the caller's possible stack alias visible at call boundaries. Only stored links use Address.
comptime FrameRef = Pointer[NoneType, MutUnsafeAnyOrigin]


trait Leaving(Movable):
    """A union with a planned release. The plan ends an arm that needs it, so what is left has nothing to end."""

    def leave(deinit self):
        ...


struct Keep[T: Movable](Movable):
    """The storage of a variable that knows whether something is in it. What is left in it ends with it, except a value whose release
    is planned: the generated code takes that out."""

    var value: Optional[Held[Self.T]]

    @always_inline
    def __init__(out self):
        self.value = None

    @always_inline
    def __init__(out self, var item: Self.T):
        self.value = Held(item^)

    @always_inline
    def __deinit__(deinit self):
        self.empty()
        self.value^.deinit_assert_empty()

    @always_inline
    def there(self) -> Bool:
        return Bool(self.value)

    @always_inline
    def empty(mut self):
        comptime if conforms_to(Self.T, Movable & Deinitable):
            if self.value:
                _ = self.value.take().open()
        elif conforms_to(Self.T, Leaving):
            if self.value:
                self.value.take().open().leave()
        else:
            self.value^.deinit_assert_empty()
            self.value = None

    @always_inline
    def at(ref self) -> ref[origin_of(self.value.value().value)] Self.T:
        return self.value.value().value

    @always_inline
    def fill(mut self, var value: Self.T):
        self.empty()
        self.value^.deinit_assert_empty()
        self.value = Held(value^)

    @always_inline
    def take(mut self) -> Self.T:
        return self.value.take().open()


struct KeepMaybe[T: Movable](Movable):
    """The storage of a variable of `T | null` whose release is planned. Its own absence says that nothing is in it."""

    var value: Optional[Self.T]

    @always_inline
    def __init__(out self):
        self.value = None

    @always_inline
    def __deinit__(deinit self):
        self.value^.deinit_assert_empty()

    @always_inline
    def there(self) -> Bool:
        return Bool(self.value)

    @always_inline
    def empty(mut self):
        self.value^.deinit_assert_empty()
        self.value = None

    @always_inline
    def at(ref self) -> ref[self.value] Optional[Self.T]:
        return self.value

    @always_inline
    def fill(mut self, var value: Optional[Self.T]):
        self.value^.deinit_assert_empty()
        self.value = value^

    @always_inline
    def take(mut self) -> Optional[Self.T]:
        var given = self.value^
        self.value = None
        return given^


@fieldwise_init
struct Wake(ImplicitlyCopyable, TrivialRegisterPassable):
    """A loan of the current owner's wake, revoked before transfer or close."""

    var at: Address
    var send: def(Address) raises Failure thin -> None


struct Head(Movable):
    """What every frame begins with, whatever its type is."""

    # Which generated struct it is.
    var number: UInt32
    var independent: Bool
    # The point where the body goes on.
    var state: UInt32
    # An item, the end or an error is there that nobody has taken.
    var answered: Bool
    var ended: Bool
    # The body runs only its cleanup.
    var closing: Bool
    var resume_close: Bool
    # The task or the sequence that this one waits for and owns, and the frame that waits for this one.
    var inner: Optional[Address]
    var waiter: Optional[Address]
    var wake: Optional[Wake]
    var registration: Optional[Block]
    var rejecting: Bool
    var failure: Optional[Failure]

    def __init__(out self):
        self.number = 0
        self.independent = False
        self.state = 0
        self.answered = False
        self.ended = False
        self.closing = False
        self.resume_close = True
        self.inner = None
        self.waiter = None
        self.wake = None
        self.registration = None
        self.rejecting = False
        self.failure = None

    @always_inline
    def end_child(mut self) raises Failure:
        """The close chain took the child. Consume its failure at the selected end."""
        if self.failure:
            raise self.failure.take()


# What `step` of a frame gives.
comptime Step = UInt8
comptime stepwaits = Step(0)
comptime stepitem = Step(1)
comptime stepends = Step(2)


struct Base[T: Movable](Movable):
    """The first field of a frame. The value is the result or an item."""

    var head: Head
    var value: Keep[Self.T]

    def __init__(out self):
        self.head = Head()
        self.value = Keep[Self.T]()

    @always_inline
    def completed(mut self, var value: Self.T) -> Step:
        """Publish the owned result before reporting completion to the poller."""
        self.value.fill(value^)
        return stepends


trait Unopened(Movable):
    """An input record starts with Head in state zero and contains no child frame."""

    comptime Executor: AnyType

    def start(deinit self, loop: Self.Executor) -> Address:
        ...


trait Stepped(Deinitable, Movable):
    """The frame of a sequence that does not need the loop. Its first field is its `Base`."""

    def step(mut self) raises Failure -> Step:
        ...


trait Suspended(Deinitable, Movable):
    """The frame of a task, or of a sequence that needs the loop. Its first field is its `Base`."""

    comptime Executor: AnyType
    comptime StepInput: AnyType

    def step(mut self, loop: Self.StepInput) raises Failure -> Step:
        ...

    def close(mut self, loop: Self.StepInput) raises Failure:
        """Run a common terminal suffix once, after either step or child failure."""
        pass

    def drop(mut self, loop: Self.Executor) raises Failure:
        """The release of a result or an item that nobody took, if it is planned."""
        pass


# The active frame owns this header until its completion step.
@always_inline
def headat(at: Address) -> ref[MutUntrackedOrigin] Head:
    return placeat[Head](at)


@always_inline
def framecell[F: Movable](mut slot: Space[F]) -> Pointer[F, MutUnsafeAnyOrigin]:
    """Storage granted by Frames.inside. End in place before the call site is reached again."""
    return slot.value.unsafe_ptr().unsafe_origin_cast[MutUnsafeAnyOrigin]()


@always_inline
def makeframe[F: Movable](
    var frame: F, number: UInt32, slot: Optional[Pointer[F, MutUnsafeAnyOrigin]] = None,
) -> Address:
    """Containment supplies stable uninitialized storage at the caller."""
    var at = slot.value() if slot else unsafe_alloc[F](1).unsafe_origin_cast[MutUnsafeAnyOrigin]()
    # Both kinds of storage remain fixed through the last use of the frame.
    at.unsafe_write(frame^)
    var result = at.unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUntrackedOrigin]()
    headat(result).number = number
    headat(result).independent = not slot
    return result


@always_inline
def freeframe[F: Deinitable & Movable](at: Address):
    var independent = headat(at).independent
    # The last owner destroys F once. Only an independent block belongs to the allocator.
    var frame = at.unsafe_bitcast[F]()
    frame.unsafe_deinit_pointee()
    if independent:
        frame.unsafe_free()


@always_inline
def requestcell[F: Movable](mut slot: Space[F]) -> Address:
    # The record cannot name the type of a recursive caller. Only its own start restores F.
    return framecell(slot).unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUntrackedOrigin]()


@always_inline
def storedcell[F: Movable](cell: Optional[Address]) -> Optional[Pointer[F, MutUnsafeAnyOrigin]]:
    if not cell:
        return None
    # The maker saved exactly this frame type in requestcell.
    return cell.value().unsafe_bitcast[F]().unsafe_origin_cast[MutUnsafeAnyOrigin]()


@always_inline
def takeinputs[F: Unopened](home: FrameRef) -> F:
    # Only the owner of the unopened handle can make this transfer.
    var at = home.unsafe_bitcast[F]()
    var independent = headat(home.unsafe_origin_cast[MutUntrackedOrigin]()).independent
    var inputs = at.unsafe_take_pointee()
    if independent:
        at.unsafe_free()
    return inputs^


@always_inline
def requestframe[F: Unopened](home: FrameRef, loop: F.Executor) -> Address:
    var at = home.unsafe_origin_cast[MutUntrackedOrigin]()
    if headat(at).state:
        return at
    return takeinputs[F](home).start(loop)


@always_inline
def finishround(mut outcome: Optional[Failure]) raises Failure:
    if outcome:
        raise outcome.take()


def beginsequence[F: Stepped](home: FrameRef):
    """Runs a sequence up to its first point, where it has not begun yet."""
    var at = home.unsafe_origin_cast[MutUntrackedOrigin]()
    try:
        _ = placeat[F](at).step()
    except failure:
        abort("a defect of the compiler: a sequence that fails before its first request")


def runframe[F: Suspended](home: FrameRef, loop: F.StepInput):
    """Run one step. Only the owner poll resumes a waiting parent."""
    var at = home.unsafe_origin_cast[MutUntrackedOrigin]()
    ref head = headat(at)
    ref frame = placeat[F](at)
    var terminal = True
    try:
        try:
            var found = frame.step(loop)
            terminal = found == stepends
            if found == stepwaits:
                return
        finally:
            if terminal:
                frame.close(loop)
        head.ended = terminal
    except failure:
        head.failure = failure^
        head.ended = True
    head.answered = True


def _close_open[F: Suspended](at: Address, loop: F.StepInput) raises Failure:
    ref head = headat(at)
    ref frame = placeat[F](at)
    try:
        if head.resume_close:
            if frame.step(loop) != stepends:
                abort("a defect of the compiler: a pause during close")
        head.end_child()
    finally:
        frame.close(loop)


def closeframe[F: Suspended](home: FrameRef, loop: F.Executor) raises Failure:
    """One frame. An ended task may own a result. An open producer handles IfReady in its closed step."""
    var at = home.unsafe_origin_cast[MutUntrackedOrigin]()
    ref head = headat(at)
    ref frame = placeat[F](at)
    try:
        if head.ended:
            if head.answered:
                frame.drop(loop)
        else:
            comptime if F.StepInput == NoneType:
                var empty: NoneType = None
                _close_open[F](at, rebind[F.StepInput](empty))
            else:
                _close_open[F](at, rebind[F.StepInput](loop))
    finally:
        # A refused retained start keeps just its outer allocation for the failure.
        if not head.rejecting:
            freeframe[F](at)


comptime StepFrame[E: AnyType] = def(Address, E) thin -> None
comptime CloseFrame[E: AnyType] = def(Address, E) raises Failure thin -> None


trait Closing:
    """The frames of a program. Only the program knows the type of a frame behind a number."""

    @staticmethod
    def close[C: AnyType](at: Address, caller: C) raises Failure:
        ...


def pollframe[E: AnyType](root: Address, loop: E, step: StepFrame[E]) -> Bool:
    """Descend to a pending leaf and deliver its answer up the waiting chain."""
    var at = root
    while True:
        while headat(at).inner:
            at = headat(at).inner.value()
        while True:
            ref head = headat(at)
            if not head.answered:
                step(at, loop)
            if not head.answered:
                if not head.inner:
                    return False
                # A new child may have a delivery whose queued poll
                # ended with its old registration at takeover.
                break
            if not head.waiter:
                return True
            at = head.waiter.take()


def endframe[E: AnyType](home: FrameRef, loop: E, close: CloseFrame[E]) raises Failure:
    """Detach all waiters before cleanup. Reverse the links for the return from each first RunEnd."""
    var at = home.unsafe_origin_cast[MutUntrackedOrigin]()
    try:
        _revoke(at, loop, True)
    finally:
        _closechain(at, loop, close)


def _closechain[E: AnyType](at: Address, loop: E, close: CloseFrame[E]) raises Failure:
    var next = Optional(at)
    var parent: Optional[Address] = None
    while next:
        var current = next.take()
        ref head = headat(current)
        if head.registration or head.wake:
            abort("a defect of the compiler: a closing frame is still registered")
        head.closing = True
        head.waiter = parent
        parent = current
        if head.inner:
            next = head.inner.take()
    var error: Optional[Failure] = None
    while parent:
        var current = parent.take()
        ref head = headat(current)
        if head.waiter:
            parent = head.waiter.take()
        # The parent's first action owns the child. Its failed end selects the closing continuation.
        if error:
            head.failure = error.take()
        try:
            close(current, loop)
        except failure:
            error = failure^
    if error:
        raise error.take()


@always_inline
def waits(mut head: Head, state: UInt32) -> Bool:
    """Whether the frame has to wait for its inner one. Then it goes on at this point."""
    # The wait transition installs the inner frame before testing readiness.
    ref inner = headat(head.inner.value())
    if inner.registration or inner.wake:
        abort("a defect of the compiler: a child was attached before takeover")
    if inner.answered:
        return False
    inner.waiter = addressof(head)
    head.state = state
    return True


@always_inline
def asks[E: AnyType](mut head: Head, at: Address, loop: E, step: StepFrame[E]):
    """Asks a sequence for its next item."""
    head.inner = at
    headat(at).answered = False
    step(at, loop)


@always_inline
def freeended[E: AnyType, //, F: Deinitable & Movable = NoneType](at: Address, loop: E, close: CloseFrame[E]):
    """The block of a frame that has ended, and of which nothing is left to take."""
    comptime if conforms_to(F, Suspended):
        freeframe[F](at)
    else:
        try:
            close(at, loop)
        except failure:
            abort("a defect of the compiler: the end of an empty frame has failed")


@always_inline
def taketask[E: AnyType, //, T: Movable, F: Deinitable & Movable = NoneType](
    at: Address, loop: E, close: CloseFrame[E],
) raises Failure -> T:
    """The result of a task that has ended. The task is gone."""
    ref base = placeat[Base[T]](at)
    if base.head.failure:
        var failure = base.head.failure.take()
        if base.value.there():
            # The task computed a result before terminal cleanup failed.
            close(at, loop)
        else:
            base.head.answered = False
            freeended[F](at, loop, close)
        raise failure^
    base.head.answered = False
    var value = base.value.take()
    freeended[F](at, loop, close)
    return value^


@always_inline
def received[E: AnyType, //, T: Movable, F: Deinitable & Movable = NoneType](
    mut head: Head, loop: E, close: CloseFrame[E],
) raises Failure -> T:
    # Completion transfers the pending task once.
    head.state = 0
    head.resume_close = True
    return taketask[T, F](head.inner.take(), loop, close)


@always_inline
def arrived[E: AnyType](mut head: Head, loop: E, close: CloseFrame[E]) raises Failure -> Optional[Address]:
    """The sequence, if it has an item. After its end or an error it is gone."""
    # The next transition consumes the suspended sequence head.
    var at = head.inner.take()
    ref inner = headat(at)
    inner.answered = False
    if not inner.ended:
        return at
    if inner.failure:
        var failure = inner.failure.take()
        freeended(at, loop, close)
        raise failure^
    freeended(at, loop, close)
    return None


@always_inline
def takeitem[T: Movable](at: Address) -> T:
    """The item that a sequence has given, once."""
    ref home = placeat[Base[T]](at).value
    if not home.there():
        abort("a defect of the compiler: an item was already claimed")
    return home.take()


struct Task[T: Movable, K: Closing](Called, not Deinitable else "a defect of the compiler: a task that is not closed"):
    """A task that runs, or whose result nobody has taken."""

    var at: Address

    @always_inline
    def __init__(out self, at: Address):
        self.at = at

    @always_inline
    def leave(deinit self) -> Address:
        return self.at

    def unclaimed(self) -> Bool:
        ref head = headat(self.at)
        return not head.answered and not head.registration

    def takeover[E: AnyType](deinit self, loop: E) -> Address:
        try:
            _revoke(self.at, loop, True)
        except failure:
            _reject(self.at, loop, Self.K.close[E], failure^)
        return self.at

    @always_inline
    def attach[E: AnyType](
        deinit self, mut head: Head, state: UInt32, loop: E, resume_close: Bool = False,
    ) -> Bool:
        """Attach one task and keep its selected cancellation convention until delivery."""
        head.inner = self^.takeover(loop)
        head.resume_close = resume_close
        return waits(head, state)

    def refused[E: AnyType](deinit self, loop: E, var failure: Failure) -> Self:
        _reject(self.at, loop, Self.K.close[E], failure^)
        return Self(self.at)

    def release[E: Raised, C: AnyType](deinit self, caller: C) raises E:
        try:
            endframe(self.at, caller, Self.K.close[C])
        except failure:
            raise raised[E](failure^)


@always_inline
def ready_task[T: Movable, //, K: Closing](var value: T, number: UInt32) -> Task[T, K]:
    """A task with no suspension retains only its completed answer."""
    var answer = Base[T]()
    answer.value.fill(value^)
    answer.head.ended = True
    answer.head.answered = True
    return Task[T, K](makeframe(answer^, number))


@always_inline
def failed_task[T: Movable, K: Closing](var failure: Failure, number: UInt32) -> Task[T, K]:
    var answer = Base[T]()
    answer.head.failure = failure^
    answer.head.ended = True
    answer.head.answered = True
    return Task[T, K](makeframe(answer^, number))


@always_inline
def start_task[F: Suspended, //, T: Movable, K: Closing](
    var frame: F, number: UInt32, loop: F.StepInput,
) -> Task[T, K]:
    """Install a complete activation before exposing its address to the eager step."""
    var at = makeframe(frame^, number)
    runframe[F](at, loop)
    return Task[T, K](at)


struct AsyncSequence[T: Movable, K: Closing](Called, not Deinitable else "a defect of the compiler: a sequence that is not closed"):
    """A sequence whose next item can come later."""

    var at: Address

    @always_inline
    def __init__(out self, at: Address):
        self.at = at

    @always_inline
    def leave(deinit self) -> Address:
        return self.at

    def release[E: Raised, C: AnyType](deinit self, caller: C) raises E:
        try:
            endframe(self.at, caller, Self.K.close[C])
        except failure:
            raise raised[E](failure^)


# Sequences that give each item at once.


@always_inline
def nextitem[F: Stepped](home: FrameRef) raises Failure -> Optional[Address]:
    """The sequence, if it has another item. After its end or an error it is gone."""
    var at = home.unsafe_origin_cast[MutUntrackedOrigin]()
    var found: Step
    try:
        found = placeat[F](at).step()
    except failure:
        freeframe[F](at)
        raise failure^
    if found == stepitem:
        return at
    freeframe[F](at)
    return None


@always_inline
def nextitemlooped[F: Suspended](home: FrameRef, loop: F.StepInput) raises Failure -> Optional[Address]:
    var at = home.unsafe_origin_cast[MutUntrackedOrigin]()
    var found: Step
    try:
        found = placeat[F](at).step(loop)
    except failure:
        freeframe[F](at)
        raise failure^
    if found == stepitem:
        return at
    freeframe[F](at)
    return None


def endsequence[F: Stepped](home: FrameRef) raises Failure:
    var at = home.unsafe_origin_cast[MutUntrackedOrigin]()
    headat(at).closing = True
    try:
        if placeat[F](at).step() != stepends:
            abort("a defect of the compiler: a pause during close")
    finally:
        freeframe[F](at)


def endsequencelooped[F: Suspended](home: FrameRef, loop: F.Executor) raises Failure:
    var at = home.unsafe_origin_cast[MutUntrackedOrigin]()
    headat(at).closing = True
    closeframe[F](at, loop)


struct Delivery(Movable):
    """The owner-only delivery callback may outlive registration or a revoked wait."""

    var active: Optional[Address]
    var failure: Optional[Failure]

    def __init__(out self):
        self.active = None
        self.failure = None

    def accept(mut self, var result: Optional[Failure]) raises Failure:
        # Take the leaf before notifying. A duplicate or late payload ends here.
        if not self.active:
            return
        var root = self.active.take()
        self.failure = result^
        while headat(root).waiter:
            root = headat(root).waiter.value()
        if headat(root).wake:
            var notice = headat(root).wake.value()
            notice.send(notice.at)


struct Subscription[E: AnyType, S: Movable](Suspended):
    """One install, one stop right. Only the package detaches and schedules."""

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
        self.base = Base[NoneType]()
        self.delivery = delivery^
        self.stop = Keep[Self.S]()
        self.stop.fill(stop^)
        self.retire = retire

    def step(mut self, loop: Self.Executor) raises Failure -> Step:
        var pending = Bool(self.delivery[].active)
        if pending and not self.base.head.closing:
            return stepwaits
        self.delivery[].active = None
        self.retire(self.stop.take(), loop, pending)
        if not self.base.head.closing:
            if self.delivery[].failure:
                raise self.delivery[].failure.take()
            self.base.value.fill(None)
        return stepends


def subscribed[E: AnyType, S: Movable, //, K: Closing](
    number: UInt32, delivery: ArcPointer[Delivery], var stop: S,
    retire: def(var S, E, Bool) raises Failure thin -> None,
) -> Task[NoneType, K]:
    var frame = Subscription[E, S](delivery.copy(), stop^, retire)
    var at = makeframe(frame^, number)
    delivery[].active = at
    return Task[NoneType, K](at)


struct Root(Movable):
    """The two checked callbacks share this cell. Only the owner ever reads it."""

    var active: Optional[Address]
    var retained: Bool

    def __init__(out self, retained: Bool):
        self.active = None
        self.retained = retained


@fieldwise_init
struct _Registration[E: AnyType](Movable):
    """First field of the rights. All admissions use the same selected executor type."""

    var root: ArcPointer[Root]
    var retire: def(Address, Self.E, Bool) raises Failure thin -> None


@fieldwise_init
struct _Rights[E: AnyType, W: Movable, S: Movable](Movable):
    var registration: _Registration[Self.E]
    var wake: Keep[Self.W]
    var stop: Keep[Self.S]
    var notify: def(Self.W) raises Failure thin -> None
    var dropwake: def(var Self.W) raises Failure thin -> None
    var dropstop: def(var Self.S, Self.E, Bool) raises Failure thin -> None


def _notify[E: AnyType, W: Movable, S: Movable](at: Address) raises Failure:
    ref rights = placeat[_Rights[E, W, S]](at)
    rights.notify(rights.wake.at())


def _retire[E: AnyType, W: Movable, S: Movable](at: Address, loop: E, cancel: Bool) raises Failure:
    ref rights = placeat[_Rights[E, W, S]](at)
    try:
        rights.dropwake(rights.wake.take())
    finally:
        if rights.stop.there():
            rights.dropstop(rights.stop.take(), loop, cancel)


def _revoke[E: AnyType](at: Address, loop: E, cancel: Bool) raises Failure:
    ref head = headat(at)
    # A direct owner can install a wake without a package registration.
    head.wake = None
    if not head.registration:
        return
    var storage = head.registration.take()
    try:
        ref registration = placeat[_Registration[E]](storage.at)
        registration.root[].active = None
        registration.retire(storage.at, loop, cancel)
    finally:
        _ = storage^


def rootrights[E: AnyType, W: Movable, S: Movable](
    root: ArcPointer[Root], var wake: W, notify: def(W) raises Failure thin -> None,
    dropwake: def(var W) raises Failure thin -> None, dropstop: def(var S, E, Bool) raises Failure thin -> None,
) -> _Rights[E, W, S]:
    var slot = _Registration[E](root.copy(), _retire[E, W, S])
    var signal = Keep[W]()
    signal.fill(wake^)
    return _Rights[E, W, S](slot^, signal^, Keep[S](), notify, dropwake, dropstop)


def _publish[E: AnyType, W: Movable, S: Movable](at: Address, var rights: _Rights[E, W, S]):
    ref head = headat(at)
    rights.registration.root[].active = at
    var storage = Block(rights^)
    head.wake = Wake(storage.at, _notify[E, W, S])
    head.registration = storage^


def retainroot[E: AnyType, W: Movable, S: Movable, T: Movable, K: Closing](
    var task: Task[T, K], var rights: _Rights[E, W, S], var stop: S,
) -> Task[T, K]:
    rights.stop.fill(stop^)
    _publish(task.at, rights^)
    return task^


def backgroundroot[E: AnyType, W: Movable, S: Movable](
    at: Address, var rights: _Rights[E, W, S], var stop: S,
) -> S:
    _publish(at, rights^)
    return stop^


def _reject[E: AnyType](at: Address, loop: E, close: CloseFrame[E], var failure: Failure):
    ref head = headat(at)
    head.rejecting = True
    try:
        _closechain(at, loop, close)
    except replacement:
        failure = replacement^
    head.rejecting = False
    head.ended = True
    head.answered = True
    head.failure = failure^


def pollroot[E: AnyType](root: ArcPointer[Root], loop: E, step: StepFrame[E]) raises Failure -> Optional[Bool]:
    if not root[].active:
        return True
    var at = root[].active.value()
    if not pollframe(at, loop, step):
        # Subscriptions deliver on the owner. No foreign worker is pending here.
        return False
    ref head = headat(at)
    if not root[].retained and head.failure:
        head.answered = False
        raise head.failure.take()
    return True


def endroot[E: AnyType](root: ArcPointer[Root], loop: E, close: CloseFrame[E]) raises Failure:
    if not root[].active:
        return
    var at = root[].active.take()
    if root[].retained:
        _revoke(at, loop, False)
        return
    try:
        _revoke(at, loop, False)
        # A stop can precede even the first poll of a failed background task.
        ref head = headat(at)
        if head.answered and head.failure:
            head.answered = False
            raise head.failure.take()
    finally:
        _closechain(at, loop, close)
