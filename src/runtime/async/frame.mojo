# The frame of a body that waits, and what the program holds of it: a task or a sequence. The generated structs have the fields.

from std.memory import MaybeUninit
from std.memory.alloc import unsafe_alloc
from std.os import abort

from .block import Address, addressof, placeat
from .fault import Failure
from .loop import Loop, waitsbackground
from .events import unhandled
from .inbox import Token
from .place import Around
from .task import Pending


struct Keep[T: Movable](Movable):
    """The storage of a variable that knows whether something is in it. What is left in it ends with it, except a value whose release
    is planned: the generated code takes that out."""

    var there: Bool
    var value: MaybeUninit[Self.T]

    @always_inline
    def __init__(out self):
        self.there = False
        self.value = MaybeUninit[Self.T]()

    def __init__(out self, *, deinit move: Self):
        self.there = move.there
        self.value = MaybeUninit[Self.T]()
        if self.there:
            # Only a live slot transfers its payload and the source shell is then empty.
            self.value.unsafe_write(move.value.unsafe_ptr().unsafe_take_pointee())
        move.value^.unsafe_forget()

    @always_inline
    def __deinit__(deinit self):
        self.empty()
        # empty has already handled the live payload.
        self.value^.unsafe_forget()

    @always_inline
    def empty(mut self):
        comptime if conforms_to(Self.T, Movable & Deinitable):
            if self.there:
                self.there = False
                # Clearing the flag gives this path the sole destruction right.
                self.value.unsafe_ptr().unsafe_deinit_pointee()

    @always_inline
    def at(ref self) -> ref[Around[origin_of(self).mut]] Self.T:
        # The current resume state requires this slot to be live.
        return Pointer(to=self.value.unsafe_assume_init()).unsafe_origin_cast[Around[origin_of(self).mut]]()[]

    @always_inline
    def fill(mut self, var value: Self.T):
        self.empty()
        # empty leaves storage ready for one initialization.
        self.value.unsafe_write(value^)
        self.there = True

    @always_inline
    def take(mut self) -> Self.T:
        self.there = False
        # The flag is cleared before handing off the live payload.
        return self.value.unsafe_ptr().unsafe_take_pointee()


struct Head(Movable):
    """What every frame begins with, whatever its type is."""

    # Which generated struct it is.
    var number: UInt32
    # The point where the body goes on.
    var state: UInt32
    # The slot of an independent root, or no slot. Only the loop can own a background frame.
    var background: Int32
    # An item, the end or an error is there that nobody has taken.
    var answered: Bool
    var ended: Bool
    # The body runs only its cleanup.
    var closing: Bool
    # The task or the sequence that this one waits for and owns, and the frame that waits for this one.
    var inner: Optional[Address]
    var waiter: Optional[Address]
    # Where it is in the queue of the loop, or -1.
    var spot: Int
    var failure: Optional[Failure]

    def __init__(out self):
        self.number = 0
        self.state = 0
        self.background = -1
        self.answered = False
        self.ended = False
        self.closing = False
        self.inner = None
        self.waiter = None
        self.spot = -1
        self.failure = None


struct Base[T: Movable](Movable):
    """The first field of a frame. The value is the result or an item."""

    var head: Head
    var value: Keep[Self.T]

    def __init__(out self):
        self.head = Head()
        self.value = Keep[Self.T]()


# What `step` of a frame gives.
comptime Step = UInt8
comptime stepwaits = Step(0)
comptime stepitem = Step(1)
comptime stepends = Step(2)


trait Stepped(Deinitable, Movable):
    """The frame of a sequence that does not need the loop. Its first field is its `Base`."""

    def step(mut self) raises Failure -> Step:
        ...


trait Suspended(Deinitable, Movable):
    """The frame of a task, or of a sequence that needs the loop. Its first field is its `Base`."""

    def step(mut self, mut loop: Loop) raises Failure -> Step:
        ...

    def drop(mut self, mut loop: Loop) raises Failure:
        """The release of a result or an item that nobody took, if it is planned."""
        pass


@always_inline
def headat(at: Address) -> ref[Around[True]] Head:
    return placeat[Head](at)


@always_inline
def makeframe[F: Deinitable & Movable](var frame: F, number: UInt32) -> Address:
    """The frame in a block of its own, where it stays."""
    # Suspension needs a stable address until the typed frame release.
    var at = unsafe_alloc[F](1)
    at.unsafe_write(frame^)
    var result = at.unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUntrackedOrigin]()
    headat(result).number = number
    return result


@always_inline
def freeframe[F: Deinitable & Movable](at: Address):
    # The last frame owner runs the destructor for the original F.
    var frame = at.unsafe_bitcast[F]()
    frame.unsafe_deinit_pointee()
    frame.unsafe_free()


# The end of a body that is closed. It passes every handler, and nobody sees it.
comptime closedplace = StaticString("closed")


@no_inline
def closed() -> Failure:
    return Failure(String(), closedplace)


def beginsequence[F: Stepped](at: Address):
    """Runs a sequence up to its first point, where it has not begun yet."""
    try:
        _ = placeat[F](at).step()
    except failure:
        abort("a defect of the compiler: a sequence that fails before its first request")


def runframe[F: Suspended](at: Address, mut loop: Loop):
    """One step of a frame. Whoever waits for it goes on in the next turn of the loop."""
    ref head = headat(at)
    try:
        var found = placeat[F](at).step(loop)
        if found == stepwaits:
            return
        head.ended = found == stepends
    except failure:
        head.failure = failure^
        head.ended = True
    head.answered = True
    if head.waiter:
        loop.queue(head.waiter.take())


def closeframe[F: Suspended](at: Address, mut loop: Loop) raises Failure:
    """The end of a frame: first what it waits for, then what nobody took, then its cleanup. The last error goes on."""
    ref head = headat(at)
    ref frame = placeat[F](at)
    var pending: Optional[Failure] = None
    if head.inner:
        try:
            loop.close(head.inner.take(), loop)
        except failure:
            pending = failure^
    if head.answered:
        try:
            frame.drop(loop)
        except failure:
            pending = failure^
    if not head.ended:
        try:
            _ = frame.step(loop)
            frame.drop(loop)
        except failure:
            if failure.place != closedplace:
                pending = failure^
    freeframe[F](at)
    if pending is not None:
        raise pending.take()


def endframe(at: Address, mut loop: Loop) raises Failure:
    """Closes a task or a sequence. From here on nothing is delivered to it or to what it waits for."""
    var next = Optional(at)
    while next:
        ref head = headat(next.value())
        head.closing = True
        head.waiter = None
        loop.unqueue(head.spot)
        head.spot = -1
        next = head.inner
    loop.close(at, loop)


@always_inline
def waits(mut head: Head, state: UInt32) -> Bool:
    """Whether the frame has to wait for its inner one. Then it goes on at this point."""
    # The wait transition installs the inner frame before testing readiness.
    ref inner = headat(head.inner.unsafe_value())
    if inner.answered:
        return False
    inner.waiter = addressof(head)
    head.state = state
    return True


@always_inline
def asks(mut head: Head, at: Address, mut loop: Loop):
    """Asks a sequence for its next item."""
    head.inner = at
    headat(at).answered = False
    loop.step(at, loop)


@always_inline
def freeended[F: Deinitable & Movable = NoneType](at: Address, mut loop: Loop):
    """The block of a frame that has ended, and of which nothing is left to take."""
    comptime if conforms_to(F, Suspended):
        freeframe[F](at)
    else:
        try:
            loop.close(at, loop)
        except failure:
            abort("a defect of the compiler: the end of an empty frame has failed")


@always_inline
def taketask[T: Movable, F: Deinitable & Movable = NoneType](at: Address, mut loop: Loop) raises Failure -> T:
    """The result of a task that has ended. The task is gone."""
    ref base = placeat[Base[T]](at)
    base.head.answered = False
    if base.head.failure:
        var failure = base.head.failure.take()
        freeended[F](at, loop)
        raise failure^
    var value = base.value.take()
    freeended[F](at, loop)
    return value^


@always_inline
def received[T: Movable, F: Deinitable & Movable = NoneType](mut head: Head, mut loop: Loop) raises Failure -> T:
    # Completion transfers the pending task once.
    return taketask[T, F](head.inner.unsafe_take(), loop)


def arrived(mut head: Head, mut loop: Loop) raises Failure -> Optional[Address]:
    """The sequence, if it has an item. After its end or an error it is gone."""
    # The next transition consumes the suspended sequence head.
    var at = head.inner.unsafe_take()
    ref inner = headat(at)
    inner.answered = False
    if not inner.ended:
        return at
    if inner.failure:
        var failure = inner.failure.take()
        freeended(at, loop)
        raise failure^
    freeended(at, loop)
    return None


@always_inline
def takeitem[T: Movable](at: Address) -> T:
    """The item that a sequence has given, once."""
    return placeat[Base[T]](at).value.take()


struct Task[T: Movable](Movable, not Deinitable else "a defect of the compiler: a task that is not closed"):
    """A task that runs, or whose result nobody has taken."""

    var at: Address

    @always_inline
    def __init__(out self, at: Address):
        self.at = at

    @always_inline
    def leave(deinit self) -> Address:
        return self.at

    def release(deinit self, mut loop: Loop) raises Failure:
        endframe(self.at, loop)


struct AsyncSequence[T: Movable](Movable, not Deinitable else "a defect of the compiler: a sequence that is not closed"):
    """A sequence whose next item can come later."""

    var at: Address

    @always_inline
    def __init__(out self, at: Address):
        self.at = at

    @always_inline
    def leave(deinit self) -> Address:
        return self.at

    def release(deinit self, mut loop: Loop) raises Failure:
        endframe(self.at, loop)


# Sequences that give each item at once.


@always_inline
def nextitem[F: Stepped](at: Address) raises Failure -> Optional[Address]:
    """The sequence, if it has another item. After its end or an error it is gone."""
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
def nextitemlooped[F: Suspended](at: Address, mut loop: Loop) raises Failure -> Optional[Address]:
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


def endsequence[F: Stepped](at: Address) raises Failure:
    headat(at).closing = True
    var pending: Optional[Failure] = None
    try:
        _ = placeat[F](at).step()
    except failure:
        if failure.place != closedplace:
            pending = failure^
    freeframe[F](at)
    if pending is not None:
        raise pending.take()


def endsequencelooped[F: Suspended](at: Address, mut loop: Loop) raises Failure:
    headat(at).closing = True
    closeframe[F](at, loop)


# Results that native code gives later.


struct Answer[T: Deinitable & Movable](Suspended):
    """The frame of a task that waits for native code."""

    var base: Base[Self.T]
    var pending: Keep[Pending[Self.T]]
    # Where the program has called it.
    var place: StaticString

    def __init__(out self):
        self.base = Base[Self.T]()
        self.pending = Keep[Pending[Self.T]]()
        self.place = StaticString()

    def step(mut self, mut loop: Loop) raises Failure -> Step:
        if self.base.head.closing:
            self.pending.take().close(loop)
            raise closed()
        if not self.pending.at().ready(loop):
            self.pending.at().wait(loop, addressof(self))
            return stepwaits
        self.base.value.fill(self.pending.take().take(loop, self.place))
        return stepends


def answers[T: Deinitable & Movable](number: UInt32, var pending: Pending[T], mut loop: Loop, place: StaticString) -> Task[T]:
    """The task for a result of native code."""
    var frame = Answer[T]()
    frame.pending.fill(pending^)
    frame.place = place
    var at = makeframe(frame^, number)
    runframe[Answer[T]](at, loop)
    return Task[T](at)


def finish[T: Movable](var task: Task[T], mut loop: Loop, place: StaticString) raises Failure -> T:
    """Runs the loop until the task has ended. If the loop fails first, the task is closed, and an error of its cleanup goes first."""
    var at = task^.leave()
    try:
        while not headat(at).answered:
            if not loop.turn():
                raise Failure("Nothing can end this wait", place)
    except failure:
        endframe(at, loop)
        raise failure^
    return taketask[T](at, loop)

def background(at: Address, mut loop: Loop):
    """Keep the frame even after its caller returns. A completed call is delivered on the next turn."""
    var token = loop.begin(waitsbackground)
    loop.places[Int(token.slot)].waiter = at
    headat(at).background = Int32(token.slot)
    loop.backgrounds += 1
    if headat(at).answered:
        loop.queue(at)


def detach(at: Address, mut loop: Loop):
    var slot = UInt32(headat(at).background)
    headat(at).background = -1
    loop.leave(Token(slot, loop.places[Int(slot)].turn))
    loop.backgrounds -= 1


def resumeone(at: Address, mut loop: Loop) raises Failure:
    """Only a background root has its answer consumed here."""
    headat(at).spot = -1
    if not headat(at).answered:
        loop.step(at, loop)
    if headat(at).background < 0 or not headat(at).answered:
        return
    detach(at, loop)
    var error: Optional[Failure] = None
    if headat(at).failure:
        error = headat(at).failure.take()
    if error:
        headat(at).answered = False
    try:
        loop.close(at, loop)
    except failure:
        error = failure^
    if error:
        unhandled(loop, error.take())


def drain(mut loop: Loop) raises Failure:
    """Only the remaining background owners prolong the entry."""
    while loop.backgrounds > 0:
        if not loop.turn():
            break


def stopbackgrounds(mut loop: Loop, var previous: Optional[Failure]) -> Optional[Failure]:
    """A close can itself start a background task. Detach each owner before calling it."""
    while loop.backgrounds > 0:
        for i in range(len(loop.places)):
            if loop.places[i].kind == waitsbackground and loop.places[i].waiter:
                var at = loop.places[i].waiter.value()
                detach(at, loop)
                try:
                    endframe(at, loop)
                except failure:
                    previous = failure^
    return previous^
