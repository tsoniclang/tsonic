# The loop: times, descriptors, threads, handlers, what is kept.

from std.ffi import external_call
from std.sys import CompilationTarget, exit
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Handler, Loop, Moment, Timer, state
from tsonic_runtime.place import constantplace
from tsonic_runtime.pool import FinishedJob, Job, Order, PoolShare
from std.memory import ArcPointer
from tsonic_runtime.task import Pending, Signal, Work


struct Checks(Movable):
    var count: Int
    var wrong: Int

    def __init__(out self):
        self.count = 0
        self.wrong = 0

    def that(mut self, right: Bool, name: String):
        self.count += 1
        if not right:
            self.wrong += 1
            print("wrong:", name)


struct Text(Work):
    comptime Result = String
    var text: String
    var wait: UInt32

    def __init__(out self, var text: String, wait: UInt32):
        self.text = text^
        self.wait = wait

    def run(deinit self) raises -> String:
        _ = external_call["usleep", Int32](self.wait)
        if self.text == "bad":
            raise Error("the work failed")
        return self.text + ", a text that is too long to be stored in place"


struct Beat(Handler):
    var left: Int
    var trace: Pointer[List[Int], MutUntrackedOrigin]

    def __init__(out self, left: Int, trace: Pointer[List[Int], MutUntrackedOrigin]):
        self.left = left
        self.trace = trace

    def end(deinit self, mut loop: Loop) raises Failure:
        pass

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        self.trace[].append(self.left)
        self.left -= 1
        if self.left == 0:
            return None
        if self.left < 0:
            raise Failure("the handler failed", "loop.mojo:1:1")
        return UInt64(1000)


@fieldwise_init
struct Restart(Handler):
    var timer: Pointer[Timer, MutUntrackedOrigin]
    var trace: Pointer[List[Int], MutUntrackedOrigin]

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        self.trace[].append(1)
        if len(self.trace[]) == 1:
            loop.refresh(self.timer[], 1_000_000_000)
            loop.refresh(self.timer[], 0)
            # A nested wait must not collect this handler.
            loop.finish(loop.sleep(0), "nested")
            return UInt64(1_000_000_000)
        if len(self.trace[]) == 2:
            loop.refresh(self.timer[], 0)
        return None

    def end(deinit self, mut loop: Loop) raises Failure:
        self.trace[].append(2)


def restarts(mut checks: Checks, mut loop: Loop) raises Failure:
    var trace = List[Int]()
    var at = Pointer(to=trace).unsafe_origin_cast[MutUntrackedOrigin]()
    var timer = loop.call(0, Beat(1, at))
    for i in range(1_000_000):
        loop.refresh(timer, UInt64(i))
    checks.that(len(loop.times) == 1 and loop.waiting == 1, "one million restarts keep one time")
    loop.refresh(timer, 0)
    loop.collect()
    loop.refresh(timer, 2_000_000_000)
    _ = loop.turn()
    checks.that(len(trace) == 0 and len(loop.times) == 1, "collected time superseded")
    loop.cancel(timer)
    var old = timer
    timer = loop.call(0, Restart(Pointer(to=timer).unsafe_origin_cast[MutUntrackedOrigin](), at))
    loop.refresh(old, 1_000_000_000)
    _ = loop.turn()
    checks.that(trace == [1] and len(loop.times) == 1, "nested wait does not reenter")
    var other = loop.call(100_000_000, Beat(1, at))
    _ = loop.turn()
    checks.that(loop.valid(other.token) and trace == [1, 1], "restart overrides interval")
    loop.cancel(other)
    _ = loop.turn()
    checks.that(trace == [1, 1, 1, 2], "restart overrides last call and releases once")
    loop.refresh(timer, 0)
    checks.that(len(loop.times) == 0 and not loop.turn(), "completed timer stays ended")


struct Own(Handler):
    """Cancels itself."""

    var timer: Pointer[Timer, MutUntrackedOrigin]
    var text: String

    def __init__(out self, timer: Pointer[Timer, MutUntrackedOrigin]):
        self.timer = timer
        self.text = String("a text of the handler that needs a block of its own")

    def end(deinit self, mut loop: Loop) raises Failure:
        pass

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        loop.cancel(self.timer[])
        return UInt64(self.text.byte_length())


struct Retained(Handler, not Deinitable):
    var trace: Pointer[List[Int], MutUntrackedOrigin]
    var n: Int

    def __init__(out self, trace: Pointer[List[Int], MutUntrackedOrigin], n: Int):
        self.trace = trace
        self.n = n

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        self.trace[].append(self.n)
        if self.n == 2:
            raise Failure("call failed", "test")
        return None

    def end(deinit self, mut loop: Loop) raises Failure:
        self.trace[].append(-self.n)
        if self.n == 3:
            _ = loop.call(0, Retained(self.trace, 4))
        if self.n == 5:
            raise Failure("end failed", "test")


@fieldwise_init
struct Observed(Handler, not Deinitable):
    var timer: Pointer[Timer, MutUntrackedOrigin]
    var trace: Pointer[List[Int], MutUntrackedOrigin]

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        var call = len(self.trace[]) + 1
        self.trace[].append(call)
        if call == 1:
            loop.refresh(self.timer[], 1_000_000_000)
            loop.refresh(self.timer[], 0)
            loop.finish(loop.sleep(0), "nested")
        if call == 3:
            return UInt64(0)
        if call == 4:
            loop.refresh(self.timer[], 0)
            loop.cancel(self.timer[])
            self.trace[].append(5)
            return UInt64(0)
        return None

    def end(deinit self, mut loop: Loop) raises Failure:
        self.trace[].append(-1)


def registered(mut checks: Checks) raises Failure:
    var trace = List[Int]()
    var at = Pointer(to=trace).unsafe_origin_cast[MutUntrackedOrigin]()
    var loop = Loop()
    try:
        var timer = loop.register(Retained(at, 6))
        checks.that(loop.waiting == 0 and not loop.turn(), "idle registration")
        loop.cancel(timer)
        loop.cancel(timer)
        var old = timer
        timer = loop.register(Observed(Pointer(to=timer).unsafe_origin_cast[MutUntrackedOrigin](), at))
        loop.refresh(old, 0)
        checks.that(not loop.turn() and trace == [-6], "idle cancel and stale refresh")
        trace.clear()
        loop.refresh(timer, 0)
        loop.collect()
        loop.refresh(timer, 1_000_000_000)
        loop.refresh(timer, 0)
        checks.that(loop.turn() and len(trace) == 0 and loop.waiting == 1, "one replacement for a collected deadline")
        checks.that(loop.turn() and trace == [1] and loop.waiting == 1, "own refresh on return of None")
        checks.that(loop.turn() and trace == [1, 2] and loop.waiting == 0, "return to idle")
        checks.that(not loop.turn(), "idle after delivery")
        loop.refresh(timer, 0)
        checks.that(loop.turn() and trace == [1, 2, 3] and loop.waiting == 1, "interval")
        checks.that(loop.turn() and trace == [1, 2, 3, 4, 5, -1], "end once after self cancellation")
        checks.that(not loop.turn() and not loop.valid(timer.token), "no time left")
        timer = loop.register(Retained(at, 2))
        loop.refresh(timer, 0)
        try:
            _ = loop.turn()
            checks.that(False, "failed registration")
        except failure:
            checks.that(failure.text == "call failed" and not loop.valid(timer.token), "failure detaches")
        timer = loop.register(Retained(at, 7))
        loop.refresh(timer, 1_000_000_000)
        loop.cancel(timer)
        checks.that(loop.waiting == 0 and not loop.turn(), "scheduled cancel")
        _ = loop.register(Retained(at, 8))
    finally:
        loop^.end()
    checks.that(trace == [1, 2, 3, 4, 5, -1, 2, -2, -7, -8], "each registration ended once")
    _ = trace^


def retained(mut checks: Checks) raises Failure:
    var trace = List[Int]()
    var at = Pointer(to=trace).unsafe_origin_cast[MutUntrackedOrigin]()
    var loop = Loop()
    try:
        var timer = loop.call(0, Retained(at, 1))
        loop.cancel(timer)
        loop.cancel(timer)
        checks.that(len(trace) == 0, "no user code from cancel")
        _ = loop.turn()
        checks.that(trace == [-1], "one end on the next turn")
        _ = loop.call(0, Retained(at, 2))
        try:
            _ = loop.turn()
        except failure:
            checks.that(failure.text == "call failed", "call failure")
        checks.that(trace == [-1, 2, -2], "end after throw")
        loop.cancel(loop.call(0, Retained(at, 5)))
        try:
            _ = loop.turn()
            checks.that(False, "an end failure must escape the turn")
        except failure:
            checks.that(failure.text == "end failed", "end failure")
        _ = loop.call(0, Retained(at, 3))
    finally:
        loop^.end()
    checks.that(trace == [-1, 2, -2, -5, -3, -4], "end all registrations without calls")
    _ = trace^


struct Counts(Defaultable, Movable):
    var of: Dict[String, Int]

    def __init__(out self):
        self.of = {}


struct Ended[number: Int](Defaultable, Movable):
    """Says when it ends."""

    var trace: Optional[Pointer[List[Int], MutUntrackedOrigin]]

    def __init__(out self):
        self.trace = None

    def __deinit__(deinit self):
        if self.trace:
            self.trace.value()[].append(Self.number)


def ended[number: Int]() -> Ended[number]:
    return Ended[number]()


def ends(mut checks: Checks) raises Failure:
    """The states of the libraries end first, the last one first, and then the constants."""
    var trace = List[Int]()
    var at = Pointer(to=trace).unsafe_origin_cast[MutUntrackedOrigin]()
    var loop = Loop()
    state[Ended[1]](loop, 0)[].trace = at
    loop.keep(5, ended[2])[].trace = at
    state[Ended[3]](loop, 2)[].trace = at
    loop.keep(1, ended[4])[].trace = at
    state[Ended[5]](loop, 7)[].trace = at
    loop^.end()
    checks.that(trace == [5, 3, 1, 4, 2], "states end before constants, the last one first")
    _ = trace^


struct Shutdown(Work):
    def __init__(out self):
        pass

    comptime Result = Int

    def run(deinit self) raises -> Int:
        var trace = List[Int]()
        var at = Pointer(to=trace).unsafe_origin_cast[MutUntrackedOrigin]()
        var loop = Loop()
        state[Ended[6]](loop, 0)[].trace = at
        _ = loop.call(0, Retained(at, 2))
        _ = loop.call(0, Retained(at, 5))
        try:
            loop^.end()
        except failure:
            if failure.text == "end failed" and trace == [-5, -2, 6]:
                return 1
        return 0


def table() -> List[String]:
    return ["one", "two, which is too long to be stored in place"]


def count(mut counts: Counts, label: String) -> Int:
    var next = counts.of.get(label, 0) + 1
    counts.of[label] = next
    return next


def must[T: Deinitable & Movable](mut loop: Loop, var pending: Pending[T], default: def() thin -> T) -> T:
    try:
        return loop.finish(pending^, "a")
    except failure:
        print("wrong:", failure.text)
        return default()


def none() -> NoneType:
    return NoneType()


def empty() -> String:
    return String()


def gone[T: Deinitable & Movable](var pending: Pending[T]):
    """The list is empty, so nobody calls it."""
    var loop = Loop()
    pending^.close(loop)
    try:
        loop^.end()
    except failure:
        print(failure.text)


def times(mut checks: Checks, mut loop: Loop) raises Failure:
    var earlier = Moment(7, 1, 2)
    var later = Moment(7, 2, 1)
    checks.that(earlier.before(later) and not later.before(earlier), "equal deadlines follow registration order")
    # So late that no machine is slow enough to see it.
    var first = loop.sleep(3_600_000_000_000)
    var second = loop.sleep(1_000_000)
    var third = loop.sleep(2_000_000)
    checks.that(not second.ready(loop), "a time waits")
    must(loop, third^, none)
    checks.that(second.ready(loop) and not first.ready(loop), "the earlier time came first")
    second^.close(loop)
    first^.close(loop)
    checks.that(loop.waiting == 0 and not loop.turn(), "nothing is waited for")
    var many = List[Pending[NoneType]]()
    for i in range(1000):
        many.append(loop.sleep(UInt64(i * 7919 % 1000) * 1000))
    for _ in range(500):
        many.pop().close(loop)
    while len(many) > 0:
        must(loop, many.pop(), none)
    many^.deinit_with(gone[NoneType])
    checks.that(loop.waiting == 0 and len(loop.times) == 0, "a thousand times")


def signals(mut checks: Checks, mut loop: Loop) raises Failure:
    var signal = Signal(loop)
    var pending = signal.pending()
    signal.wake(loop)
    signal.wake(loop)
    checks.that(not pending.ready(loop), "nothing goes on inside of the call")
    _ = loop.finish(pending^, "a")
    signal.wake(loop)
    checks.that(loop.waiting == 0 and not loop.turn(), "a signal that is given later")
    var idle = Signal(loop).pending()
    try:
        checks.that(not loop.turn() and not idle.ready(loop), "a signal without a sender stays pending")
    finally:
        idle^.close(loop)


def waits(mut loop: Loop, writing: Bool, descriptor: Int32) -> Pending[NoneType]:
    try:
        return loop.writable(descriptor) if writing else loop.readable(descriptor)
    except error:
        print("wrong:", error)
        return Pending[NoneType](NoneType())


def descriptors(mut checks: Checks, mut loop: Loop) raises:
    var pipe = Array[Int32, 2](fill=0)
    _ = external_call["pipe", Int32](Pointer(to=pipe))
    var byte: UInt8 = 7
    var reading = waits(loop, False, pipe[0])
    checks.that(refuses(loop, pipe[0]) == "The descriptor has a wait of this kind already", "a second wait")
    var writing = waits(loop, True, pipe[1])
    must(loop, writing^, none)
    checks.that(not reading.ready(loop), "an empty pipe")
    _ = external_call["write", Int](pipe[1], Pointer(to=byte), UInt64(1))
    must(loop, reading^, none)
    byte = 0
    _ = external_call["read", Int](pipe[0], Pointer(to=byte), UInt64(1))
    checks.that(byte == 7, "a byte")
    # A wait that is closed, and a new one for the same descriptor.
    waits(loop, False, pipe[0]).close(loop)
    reading = waits(loop, False, pipe[0])
    _ = external_call["close", Int32](pipe[1])
    must(loop, reading^, none)
    checks.that(external_call["read", Int](pipe[0], Pointer(to=byte), UInt64(1)) == 0, "a closed pipe")
    # The number is used again for something else.
    _ = external_call["close", Int32](pipe[0])
    _ = external_call["pipe", Int32](Pointer(to=pipe))
    _ = external_call["write", Int](pipe[1], Pointer(to=byte), UInt64(1))
    must(loop, waits(loop, False, pipe[0]), none)
    _ = external_call["close", Int32](pipe[0])
    _ = external_call["close", Int32](pipe[1])
    var path = String("/bin/sh\0")
    var file = external_call["open", Int32](path.unsafe_ptr(), Int32(0))
    must(loop, waits(loop, False, file), none)
    _ = external_call["close", Int32](file)
    checks.that(refuses(loop, file) == "The descriptor is not open" and loop.waiting == 0, "a closed descriptor")


def deliverone(mut checks: Checks, mut loop: Loop):
    try:
        checks.that(loop.turn(), "a queued answer")
    except failure:
        checks.that(False, failure.text)


def interrupting(mut checks: Checks, mut loop: Loop):
    loop.interrupt(-1)
    var pair = Array[Int32, 2](fill=0)
    # AF_UNIX, SOCK_STREAM. Both directions are on the same descriptor.
    _ = external_call["socketpair", Int32](Int32(1), Int32(1), Int32(0), Pointer(to=pair))
    var reading = waits(loop, False, pair[0])
    var writing = waits(loop, True, pair[0])
    loop.interrupt(pair[0])
    loop.interrupt(pair[0])
    checks.that(len(loop.woken) == 2 and not reading.ready(loop) and not writing.ready(loop), "interrupt queues each direction once")
    must(loop, reading^, none)
    must(loop, writing^, none)
    # Only the writer closed. The live reader tries again, before any byte arrives.
    reading = waits(loop, False, pair[0])
    var byte: UInt8 = 11
    _ = external_call["write", Int](pair[1], Pointer(to=byte), UInt64(1))
    loop.collect()
    var count = len(loop.answers)
    loop.interrupt(pair[0])
    checks.that(count == 1 and len(loop.woken) == 0, "an answer already collected is not repeated")
    must(loop, reading^, none)
    byte = 0
    _ = external_call["read", Int](pair[0], Pointer(to=byte), UInt64(1))
    checks.that(byte == 11, "the reader can wait again")
    reading = waits(loop, False, pair[0])
    loop.interrupt(pair[0])
    var first = pair[0]
    _ = external_call["close", Int32](pair[0])
    _ = external_call["close", Int32](pair[1])
    _ = external_call["pipe", Int32](Pointer(to=pair))
    checks.that(first == pair[0], "the number is reused before delivery")
    var next = waits(loop, False, pair[0])
    reading^.close(loop)
    deliverone(checks, loop)
    checks.that(not next.ready(loop) and refuses(loop, pair[0]) == "The descriptor has a wait of this kind already", "closing the old wait cannot detach the new one")
    loop.interrupt(pair[0])
    next^.close(loop)
    var again = waits(loop, False, pair[0])
    deliverone(checks, loop)
    checks.that(not again.ready(loop), "stale interruption for a reused slot")
    _ = external_call["write", Int](pair[1], Pointer(to=byte), UInt64(1))
    must(loop, again^, none)
    _ = external_call["close", Int32](pair[0])
    _ = external_call["close", Int32](pair[1])
    checks.that(loop.waiting == 0, "no wait after interrupt")


def refuses(mut loop: Loop, descriptor: Int32) -> String:
    try:
        loop.readable(descriptor).close(loop)
    except error:
        return String(error)
    return "accepted"


struct Traffic(Movable):
    var ran: List[Int]
    var refused: List[Int]
    var drops: List[Int]

    def __init__(out self, size: Int):
        self.ran = {}
        self.refused = {}
        self.drops = List[Int](length=size, fill=0)


@fieldwise_init
struct Recorded(FinishedJob):
    # Only the driving thread touches this queue and its log.
    var log: ArcPointer[Traffic]
    var number: Int

    def finish(deinit self, worker: Bool):
        if worker:
            self.log.ptr().unsafe_mut_cast[True]()[].ran.append(self.number)
        else:
            self.log.ptr().unsafe_mut_cast[True]()[].refused.append(self.number)

    def __deinit__(deinit self):
        self.log.ptr().unsafe_mut_cast[True]()[].drops[self.number] += 1


def continuous(mut checks: Checks, depth: Int, *, refuse: Bool):
    # One thread drives the queue directly. No native worker can drain it.
    var pool = PoolShare()
    comptime count = 16_384
    var log = ArcPointer[Traffic](Traffic(count + depth))
    for i in range(depth):
        _ = pool.at[].queue.add(Order(Recorded(log.copy(), i)))
    var bounded = True
    var capacity = 0
    for i in range(count):
        var claim = pool.at[].queue.next()
        claim.take().finish(worker=True)
        _ = pool.at[].queue.add(Order(Recorded(log.copy(), i + depth)))
        if i == depth:
            capacity = pool.at[].queue.orders.capacity()
        if i > depth and pool.at[].queue.orders.capacity() != capacity:
            bounded = False
        if len(pool.at[].queue.orders) >= 2 * depth:
            bounded = False
    checks.that(bounded, "continuous work keeps bounded queue storage")
    if refuse:
        var starts = pool.at[].queue.threads
        for _ in range(starts):
            pool.refused()
    pool.close()
    var ordered = len(log.ptr()[].ran) == count
    for i in range(len(log.ptr()[].ran)):
        ordered = ordered and log.ptr()[].ran[i] == i
    checks.that(ordered, "every claimed order ran once in arrival order")
    var retired = len(log.ptr()[].refused) == (depth if refuse else 0)
    for i in range(len(log.ptr()[].refused)):
        retired = retired and log.ptr()[].refused[i] == count + i
    for i in range(count + depth):
        var expected = 1 if not refuse and i >= count else 0
        retired = retired and log.ptr()[].drops[i] == expected
    checks.that(retired, "only pending orders were refused or dropped, each once")


def refused_pair(mut checks: Checks, mut loop: Loop):
    # Hold both reservations open without asking the OS for a thread.
    var pool = PoolShare()
    var first = Pending[String](loop)
    var second = Pending[String](loop)
    checks.that(pool.at[].queue.add(Order(Job[Text](Text("one", 0), first.sender(loop)))), "first reservation")
    checks.that(pool.at[].queue.add(Order(Job[Text](Text("two", 0), second.sender(loop)))), "second reservation")
    pool.refused()
    checks.that(pool.at[].queue.threads == 1 and pool.at[].queue.first == 0 and len(pool.at[].queue.orders) == 2, "one start remains")
    pool.refused()
    checks.that(pool.at[].queue.threads == 0 and len(pool.at[].queue.orders) == 0, "last refusal drains both")
    pool.close()
    var failures = 0
    try:
        _ = loop.finish(first^, "first")
    except error:
        if error.text == "The system has no thread left":
            failures += 1
    try:
        _ = loop.finish(second^, "second")
    except error:
        if error.text == "The system has no thread left":
            failures += 1
    checks.that(failures == 2, "each waiting call received the refusal")


def threads(mut checks: Checks, mut loop: Loop) raises Failure:
    continuous(checks, 2, refuse=True)
    continuous(checks, 5, refuse=False)
    refused_pair(checks, loop)
    comptime if CompilationTarget.is_linux():
        var saved = Array[UInt64, 2](fill=0)
        checks.that(external_call["getrlimit", Int32](Int32(6), Pointer(to=saved)) == 0, "read task limit")
        var limit: Array[UInt64, 2] = [1, saved[1]]
        checks.that(external_call["setrlimit", Int32](Int32(6), Pointer(to=limit)) == 0, "limit tasks")
        for _ in range(6):
            var text = String()
            try:
                _ = loop.finish(loop.work(Text("must not run", 0)), "start")
            except failure:
                text = failure.text
            checks.that(text == "The system has no thread left", "missing worker error: " + text)
        _ = loop.finish(loop.sleep(1000), "timer")
        checks.that(loop.waiting == 0, "a failed worker left a wait")
        checks.that(external_call["setrlimit", Int32](Int32(6), Pointer(to=saved)) == 0, "restore task limit")
    checks.that(loop.finish(loop.work(Shutdown()), "worker") == 1, "worker cleans after failed end")
    var all = List[Pending[String]]()
    for i in range(200):
        all.append(loop.work(Text(String(i), 10)))
    while len(all) > 0:
        var number = len(all) - 1
        var text = must(loop, all.pop(), empty)
        checks.that(text == String(number) + ", a text that is too long to be stored in place", "result " + String(number))
    all^.deinit_with(gone[String])
    var error = String()
    try:
        _ = loop.finish(loop.work(Text("bad", 0)), "main.ts:1:2")
    except failure:
        error = failure.text + " " + failure.place
    checks.that(error == "the work failed main.ts:1:2", "work that fails: " + error)
    var pending = Pending[String](loop)
    _ = pending.sender(loop)
    try:
        _ = loop.finish(pending^, "main.ts:1:3")
    except failure:
        error = failure.text
    checks.that(error == "The operation ended without a result", "a sender that goes away")
    # One that is closed while its work runs.
    loop.work(Text("late", 2000)).close(loop)
    _ = loop.finish(loop.sleep(5_000_000), "a")
    checks.that(loop.waiting == 0, "nothing is left")


def handlers(mut checks: Checks, mut loop: Loop) raises Failure:
    var trace = List[Int]()
    var at = Pointer(to=trace).unsafe_origin_cast[MutUntrackedOrigin]()
    _ = loop.call(0, Beat(3, at))
    while loop.turn():
        pass
    checks.that(trace == [3, 2, 1], "three calls")
    var timer = loop.call(0, Beat(5, at))
    loop.cancel(timer)
    loop.cancel(timer)
    checks.that(not loop.turn(), "a handler that was cancelled")
    timer = loop.call(0, Own(Pointer(to=timer).unsafe_origin_cast[MutUntrackedOrigin]()))
    while loop.turn():
        pass
    checks.that(loop.waiting == 0 and not loop.valid(timer.token), "a handler that cancels itself")
    var error = String()
    _ = loop.call(0, Beat(0, at))
    try:
        while loop.turn():
            pass
    except failure:
        error = failure.text
    checks.that(error == "the handler failed" and loop.waiting == 0, "a handler that fails")
    # The wait of whoever turns the loop is given up too.
    error = String()
    _ = loop.call(0, Beat(0, at))
    try:
        _ = loop.finish(loop.sleep(60_000_000_000), "a")
    except failure:
        error = failure.text
    checks.that(error == "the handler failed" and loop.waiting == 0 and len(loop.times) == 0, "a handler that fails during a wait")
    _ = trace^


def main() raises:
    var checks = Checks()
    var loop = Loop()
    var first = constantplace[List[String], "program.a.4", table]()
    var again = constantplace[List[String], "program.a.4", table]()
    var different = constantplace[List[String], "program.a.5", table]()
    var separate = constantplace[List[String], "program.b.4", table]()
    checks.that(first[][0] == "one" and first == again, "a table is made once")
    checks.that(first != different and first != separate, "program and constant both contribute to identity")
    checks.that(count(state[Counts](loop, 1)[], "a") == 1 and count(state[Counts](loop, 1)[], "a") == 2, "a state stays")
    try:
        times(checks, loop)
        signals(checks, loop)
        threads(checks, loop)
        handlers(checks, loop)
        restarts(checks, loop)
        registered(checks)
        retained(checks)
        ends(checks)
        interrupting(checks, loop)
    except failure:
        checks.that(False, failure.text)
    try:
        descriptors(checks, loop)
    except error:
        checks.that(False, String(error))
    # Work that still runs when the loop ends.
    loop.work(Text("late", 20000)).close(loop)
    try:
        loop^.end()
    except failure:
        checks.that(False, failure.text)
    _ = external_call["usleep", Int32](UInt32(40000))
    print(checks.count, "checks")
    if checks.wrong != 0:
        exit(1)
