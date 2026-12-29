# The loop of a thread: what it waits for, and what it keeps. A thread has one, and only this thread uses it.

from std.os import abort
from std.sys import exit
from std.time import perf_counter_ns

from .block import Address, Block
from .callback import Callback, Called
from .events import Events, enderror, ending, releasehooks, unhandled
from .fault import Failure, report
from .frame import headat, resumeone, settle
from .inbox import InboxShare, Letter, Token
from .poller import Poller
from .pool import FinishedJob, PoolShare, retirethread
from .task import Pending, Work

trait Handler(Callback):
    """A native callback for a deadline or a readable descriptor."""

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        """Gives the nanoseconds until the next call, or nothing if there is none."""
        ...

@fieldwise_init
struct Timer(ImplicitlyCopyable, Movable):
    """A handler that the loop has. After its last call it names nothing."""

    var token: Token

comptime StepFrame = def(Address, mut Loop) thin -> None
comptime CloseFrame = def(Address, mut Loop) raises Failure thin -> None

def noframe(at: Address, mut loop: Loop):
    """For a program without frames."""
    abort("a defect of the compiler: a frame that the loop does not know")

def noend(at: Address, mut loop: Loop) raises Failure:
    noframe(at, loop)

comptime Scheduled = Called[def(Address, mut Loop) raises Failure thin -> Optional[UInt64]]

def called[H: Handler](at: Address, mut loop: Loop) raises Failure -> Optional[UInt64]:
    # The registered callback retains the matching H.
    return at.unsafe_bitcast[H]()[].call(loop)

@fieldwise_init
struct Kind(ImplicitlyCopyable, Movable):
    """What a wait waits for."""

    var number: UInt8

    def __eq__(self, other: Self) -> Bool:
        return self.number == other.number

comptime waitssender = Kind(0)
comptime waitsreading = Kind(1)
comptime waitswriting = Kind(2)
comptime waitstime = Kind(3)
comptime waitssignal = Kind(4)
comptime waitsrefresh = Kind(5)
comptime waitsbackground = Kind(6)
comptime retired = Kind(7)

def counted(kind: Kind) -> Bool:
    """A signal counts when sent. A registration counts while scheduled."""
    return not (kind == waitssignal or kind == waitsrefresh or kind == waitsbackground)

struct Place(Movable):
    """One wait. The turn goes up when the wait is given up, so that a later answer finds another number."""

    var turn: UInt32
    var kind: Kind
    var arrived: Bool
    var descriptor: Int32
    # Where its time is in the heap, or -1.
    var spot: Int
    var letter: Optional[Letter]
    # The frame that waits here.
    var waiter: Optional[Address]
    var called: Optional[Scheduled]
    # Last deadline requested during a call.
    var restart: Optional[UInt64]

    def __init__(out self):
        self.turn = 0
        self.kind = waitssender
        self.arrived = False
        self.descriptor = -1
        self.spot = -1
        self.letter = None
        self.waiter = None
        self.called = None
        self.restart = None

@fieldwise_init
struct Moment(ImplicitlyCopyable, Movable):
    """A time and the place that waits for it. Of two equal times the one that was asked for first comes first."""

    var at: UInt64
    var order: UInt64
    var slot: UInt32

    def before(self, other: Self) -> Bool:
        return self.at < other.at or (self.at == other.at and self.order < other.order)

def now() -> UInt64:
    return UInt64(perf_counter_ns())

struct Outside(Movable):
    """What is needed as soon as something outside of the program is waited for."""

    var inbox: InboxShare
    var poller: Poller

    def __init__(out self):
        self.inbox = InboxShare()
        self.poller = Poller(self.inbox.at[].bell)

struct Loop(Movable, not Deinitable else "end the loop on its own thread"):
    # Only the first thread supplies the status at the normal end of the program.
    var status: Optional[Int32]
    var events: Optional[Events]
    var shutting: Bool
    # Dispatch by frame number because Mojo rejects cyclic function addresses.
    var step: StepFrame
    var close: CloseFrame
    # The frames that can go on, in their order, and how many of them had their turn. An entry that was closed is empty.
    var ready: List[Optional[Address]]
    var resumed: Int
    var places: List[Place]
    var detached: List[Scheduled]
    var free: List[UInt32]
    # How many waits have no answer yet.
    var waiting: Int
    var backgrounds: Int
    # Answers that nobody has handled, the first one last.
    var answers: List[Letter]
    # Waits that ended on this thread, in their order. They are handled with the next answers.
    var woken: List[Token]
    # A heap with the earliest time first.
    var times: List[Moment]
    var order: UInt64
    var outside: Optional[Outside]
    var pool: Optional[PoolShare]
    # What it keeps, in the order in which it was made, and by number where each value is.
    var constants: List[Block]
    var states: List[Block]
    var made: List[Optional[Address]]

    def __init__(out self, step: StepFrame = noframe, close: CloseFrame = noend):
        self.status = None
        self.events = None
        self.shutting = False
        self.step = step
        self.close = close
        self.ready = {}
        self.resumed = 0
        self.places = {}
        self.detached = {}
        self.free = {}
        self.waiting = 0
        self.backgrounds = 0
        self.answers = {}
        self.woken = {}
        self.times = {}
        self.order = 0
        self.outside = None
        self.pool = None
        self.constants = {}
        self.states = {}
        self.made = {}

    def end(deinit self) raises Failure:
        var error = self.endhandlers()
        # First nothing new can arrive. A state can still use a constant, so the constants go last.
        if self.pool:
            self.pool.value().close()
        if self.outside:
            self.outside.value().inbox.close()
        self.answers.clear()
        self.places.clear()
        while len(self.states) > 0:
            _ = self.states.pop()
        while len(self.constants) > 0:
            _ = self.constants.pop()
        if error:
            raise error.take()

    # What the loop keeps: constants, and the states of libraries. The backend gives each a number.

    @always_inline
    def keep[T: Deinitable & Movable](mut self, number: Int, make: def() thin -> T) -> Pointer[T, MutUnsafeAnyOrigin]:
        """A constant."""
        if not self.has(number):
            self.fill(number, make)
        return self.at[T](number)

    # State numbers are nonnegative and the length test guards the slot.
    @always_inline
    def has(self, number: Int) -> Bool:
        return number < len(self.made) and self.made[number] is not None

    @always_inline
    def at[T: AnyType](self, number: Int) -> Pointer[T, MutUnsafeAnyOrigin]:
        # Registration fixes T and fills this slot before lookup.
        return self.made[number].value().unsafe_bitcast[T]().unsafe_origin_cast[MutUnsafeAnyOrigin]()

    @no_inline
    def fill[T: Deinitable & Movable](mut self, number: Int, make: def() thin -> T):
        var block = Block(make())
        self.enter(number, block.at)
        self.constants.append(block^)

    @no_inline
    def first[T: Defaultable & Deinitable & Movable](mut self, number: Int):
        var block = Block(T())
        self.enter(number, block.at)
        self.states.append(block^)

    def enter(mut self, number: Int, at: Address):
        while len(self.made) <= number:
            self.made.append(None)
        self.made[number] = at

    def readable(mut self, descriptor: Int32) raises -> Pending[NoneType]:
        """Ends when reading would not wait, also at the end or after an error, which the next call reports."""
        return Pending[NoneType](NoneType(), self.watch(descriptor, waitsreading))

    def when_readable[H: Handler](mut self, descriptor: Int32, var handler: H) raises:
        var token: Token
        try:
            token = self.watch(descriptor, waitsreading)
        except error:
            try:
                handler^.end(self)
            except failure:
                raise Error(failure.text)
            raise error^
        self.places[Int(token.slot)].called = Scheduled(handler^, called[H])

    def writable(mut self, descriptor: Int32) raises -> Pending[NoneType]:
        return Pending[NoneType](NoneType(), self.watch(descriptor, waitswriting))

    def interrupt(mut self, descriptor: Int32):
        """Detach both waits before closing. Waiters recheck the stream on a later turn."""
        if not self.outside:
            return
        var start = len(self.woken)
        self.outside.value().poller.interrupt(descriptor, self.woken)
        for i in range(start, len(self.woken)):
            self.places[Int(self.woken[i].slot)].descriptor = -1

    def watch(mut self, descriptor: Int32, kind: Kind) raises -> Token:
        var token = self.begin(kind)
        var waits: Bool
        try:
            waits = self.outside.value().poller.watch(descriptor, kind == waitswriting, token)
        except error:
            self.leave(token)
            raise error^
        if waits:
            self.places[Int(token.slot)].descriptor = descriptor
        else:
            self.woken.append(token)
        return token

    def sleep(mut self, nanoseconds: UInt64) -> Pending[NoneType]:
        var token = self.begin(waitstime)
        self.schedule(token, nanoseconds)
        return Pending[NoneType](NoneType(), token)

    def submit[J: FinishedJob](mut self, var job: J):
        if not self.pool:
            self.pool = PoolShare()
        self.pool.value().submit(job^)

    def work[W: Work](mut self, var work: W) -> Pending[W.Result]:
        """Runs the work on a thread of the pool."""
        var pending = Pending[W.Result](self)
        if not self.pool:
            self.pool = PoolShare()
        self.pool.value().add(work^, pending.sender(self))
        return pending^

    def call[H: Handler](mut self, nanoseconds: UInt64, var handler: H) -> Timer:
        """Calls the handler after this time."""
        var token = self.begin(waitstime)
        self.places[Int(token.slot)].called = Scheduled(handler^, called[H])
        self.schedule(token, nanoseconds)
        return Timer(token)

    def register[H: Handler](mut self, var handler: H) -> Timer:
        """Keeps the handler until cancel or loop end. Refresh sets the first deadline."""
        var token = self.begin(waitsrefresh)
        self.places[Int(token.slot)].called = Scheduled(handler^, called[H])
        return Timer(token)

    def refresh(mut self, timer: Timer, nanoseconds: UInt64):
        """Restart a live timer without replacing its handler."""
        var token = timer.token
        if not self.valid(token):
            return
        ref place = self.places[Int(token.slot)]
        if not place.called:
            place.restart = now() + nanoseconds
            return
        var spot = place.spot
        if spot >= 0:
            self.unschedule(spot)
        self.schedule(token, nanoseconds)

    def cancel(mut self, timer: Timer):
        if self.valid(timer.token):
            ref place = self.places[Int(timer.token.slot)]
            if place.called:
                self.detached.append(place.called.take())
            self.leave(timer.token)

    def endhandlers(mut self) -> Optional[Failure]:
        """End one batch at a time. Its ends can start tasks and register handlers."""
        var error: Optional[Failure] = None
        while True:
            error = settle(self, error^)
            for i in range(len(self.places)):
                if self.places[i].called:
                    self.cancel(Timer(Token(UInt32(i), self.places[i].turn)))
            if len(self.detached) == 0:
                if not self.events:
                    break
                error = releasehooks(self, error^)
                continue
            while len(self.detached) > 0:
                var handler = self.detached.pop()
                try:
                    handler.finish(handler.at, self)
                except failure:
                    error = enderror(self, error^, failure^)
        return error^

    def begin(mut self, kind: Kind) -> Token:
        if not self.outside:
            self.outside = Outside()
        if len(self.free) == 0:
            if len(self.places) > 0xffffffff:
                abort("the loop has no wait slots left")
            self.places.append(Place())
            self.free.append(UInt32(len(self.places) - 1))
        var slot = self.free.pop()
        ref place = self.places[Int(slot)]
        place.kind = kind
        if counted(kind):
            self.waiting += 1
        return Token(slot, place.turn)

    def wake(mut self, token: Token):
        if not self.valid(token) or not self.places[Int(token.slot)].kind == waitssignal:
            return
        self.places[Int(token.slot)].kind = waitssender
        self.waiting += 1
        self.woken.append(token)

    def valid(self, token: Token) -> Bool:
        ref place = self.places[Int(token.slot)]
        return place.turn == token.turn and not place.kind == retired

    def leave(mut self, token: Token):
        """Gives a wait up. An answer that is there and that nobody took is released."""
        ref place = self.places[Int(token.slot)]
        if not place.arrived:
            if counted(place.kind):
                self.waiting -= 1
            var spot = place.spot
            if place.descriptor >= 0:
                self.outside.value().poller.end(place.descriptor, place.kind == waitswriting, token)
            if spot >= 0:
                self.unschedule(spot)
        self.retire(token.slot)

    def retire(mut self, slot: UInt32):
        ref place = self.places[Int(slot)]
        if place.turn == 0xffffffff:
            place.kind = retired
        else:
            place.turn += 1
            self.free.append(slot)
        place.arrived = False
        place.descriptor = -1
        place.letter = None
        place.waiter = None
        place.called = None
        place.restart = None

    def queue(mut self, at: Address):
        """The frame goes on in a later turn."""
        headat(at).spot = len(self.ready)
        self.ready.append(at)

    def unqueue(mut self, spot: Int):
        if spot >= 0:
            self.ready[spot] = None

    def resume(mut self) raises Failure -> Bool:
        """One step of the next frame that can go on. False if there is none."""
        while self.resumed < len(self.ready):
            var next = self.ready[self.resumed]
            self.resumed += 1
            if self.resumed == len(self.ready):
                self.ready.clear()
                self.resumed = 0
            if next:
                resumeone(next.value(), self)
                return True
        return False

    def turn(mut self, block: Bool = False) raises Failure -> Bool:
        """A pending owner may require a blocking turn even without a wake source."""
        while len(self.detached) > 0:
            var handler = self.detached.pop()
            try:
                handler.finish(handler.at, self)
            except failure:
                unhandled(self, failure^, False)
        if self.resume():
            return True
        while len(self.answers) == 0:
            if self.waiting == 0 and not block:
                return False
            self.collect()
        self.deliver(self.answers.pop())
        return True

    def collect(mut self):
        var limit: Optional[UInt64] = None
        if len(self.woken) > 0:
            limit = UInt64(0)
        elif len(self.times) > 0:
            var time = now()
            limit = self.times[0].at - time if self.times[0].at > time else 0
        if not self.outside:
            self.outside = Outside()
        ref outside = self.outside.value()
        var ready = List[Token]()
        if outside.poller.sleep(limit, ready):
            self.answers = outside.inbox.collect()
        self.answers.reserve(len(self.answers) + len(self.woken) + len(ready) + len(outside.poller.failed))
        for token in outside.poller.failed:
            self.answers.append(Letter(token, True))
        outside.poller.failed.clear()
        for token in self.woken:
            self.answers.append(Letter(token))
        self.woken.clear()
        for token in ready:
            self.places[Int(token.slot)].descriptor = -1
            self.answers.append(Letter(token))
        if len(self.times) > 0:
            var time = now()
            while len(self.times) > 0 and self.times[0].at <= time:
                var slot = self.times[0].slot
                self.unschedule(0)
                self.answers.append(Letter(Token(slot, self.places[Int(slot)].turn)))
        self.answers.reverse()

    def deliver(mut self, var letter: Letter) raises Failure:
        var token = letter.to
        # A wait that was closed, or one that has its answer: the letter is released here.
        if not self.valid(token) or self.places[Int(token.slot)].arrived:
            return
        ref place = self.places[Int(token.slot)]
        if place.called:
            # A collected time superseded by refresh. The next collection follows this batch.
            if place.spot >= 0:
                return
            try:
                self.run(token, letter.rearmfailed)
            except failure:
                unhandled(self, failure^, False)
            return
        place.arrived = True
        place.letter = letter^
        self.waiting -= 1
        var waiter = place.waiter
        if waiter:
            self.queue(waiter.value())

    def run(mut self, token: Token, failed: Bool) raises Failure:
        """A handler is not in its place while it runs, so it can cancel itself."""
        var called = self.places[Int(token.slot)].called.take()
        var next: Optional[UInt64]
        try:
            if failed:
                raise Failure("The descriptor is not open", "when_readable")
            next = called.call(called.at, self)
        except failure:
            if self.valid(token):
                self.leave(token)
            called.finish(called.at, self)
            raise failure^
        if self.valid(token):
            ref place = self.places[Int(token.slot)]
            if not place.kind == waitsreading and (place.restart or next):
                var deadline = place.restart.take() if place.restart else now() + next.value()
                place.called = called^
                self.scheduleat(token, deadline)
                return
            if place.kind == waitsrefresh:
                place.called = called^
                return
            self.leave(token)
        called.finish(called.at, self)

    def finish[T: Deinitable & Movable](mut self, var pending: Pending[T], place: StaticString) raises Failure -> T:
        """Runs until the result is there."""
        try:
            while not pending.ready(self):
                _ = self.turn(True)
        except failure:
            pending^.close(self)
            raise failure^
        return pending^.take(self, place)

    def schedule(mut self, token: Token, nanoseconds: UInt64):
        self.scheduleat(token, now() + nanoseconds)

    def scheduleat(mut self, token: Token, deadline: UInt64):
        if self.places[Int(token.slot)].kind == waitsrefresh:
            self.waiting += 1
        self.order += 1
        self.times.append(Moment(deadline, self.order, token.slot))
        self.rise(len(self.times) - 1)

    def unschedule(mut self, spot: Int):
        ref place = self.places[Int(self.times[spot].slot)]
        if place.kind == waitsrefresh:
            self.waiting -= 1
        place.spot = -1
        var last = self.times.pop()
        if spot == len(self.times):
            return
        self.times[spot] = last
        self.sink(spot)
        self.rise(spot)

    def rise(mut self, start: Int):
        var spot = start
        var moment = self.times[spot]
        while spot > 0:
            var above = (spot - 1) // 2
            var other = self.times[above]
            if not moment.before(other):
                break
            self.put(spot, other)
            spot = above
        self.put(spot, moment)

    def sink(mut self, start: Int):
        var spot = start
        var moment = self.times[spot]
        while True:
            var below = 2 * spot + 1
            if below + 1 < len(self.times) and self.times[below + 1].before(self.times[below]):
                below += 1
            if below >= len(self.times):
                break
            var other = self.times[below]
            if not other.before(moment):
                break
            self.put(spot, other)
            spot = below
        self.put(spot, moment)

    def put(mut self, spot: Int, moment: Moment):
        self.times[spot] = moment
        self.places[Int(moment.slot)].spot = spot

@always_inline
def callbacks[T: AnyType](loop: Loop, number: Int) -> Pointer[T, ImmUnsafeAnyOrigin]:
    """Only newloop knows the addresses of the program's callback methods."""
    if not loop.has(number):
        abort("a native callback needs a loop made by newloop")
    # The loop retains the callback state for the duration of this loan.
    return loop.at[T](number).unsafe_mut_cast[False]()

@always_inline
def state[T: Defaultable & Deinitable & Movable](mut loop: Loop, number: Int) -> Pointer[T, MutUnsafeAnyOrigin]:
    """What a native file keeps between two calls."""
    if not loop.has(number):
        loop.first[T](number)
    return loop.at[T](number)

def endprogram(var loop: Loop, var previous: Optional[Failure] = None):
    """Release the first thread's loop before applying its status."""
    if previous or loop.events or loop.backgrounds:
        previous = ending(loop, previous^)
    var status = loop.status
    try:
        loop^.end()
    except failure:
        previous = failure^
    var last = retirethread()
    if last:
        return report(last.value())
    if previous:
        return report(previous.value())
    if status is not None and status.value() != 0:
        exit(status.value())
