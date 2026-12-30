from std.memory import ArcPointer
from std.atomic import Atomic
from std.ffi import _Global, external_call
from std.sys import CompilationTarget
from tsonic_runtime.inbox import Condition as Signal, Lock as SleepingLock
from tsonic_runtime.fault import Failure, report
from tsonic_runtime.place import Change, _lendstate, lend
from tsonic_runtime.pool import FinishedJob, Order, PoolShare, Thread, _start, startthread
from tsonic_runtime.task import Transfer


struct Group(Movable, Deinitable):
    # Only the invoking body can use this token. A worker never receives it.
    var _jobs: ArcPointer[List[Optional[Thread[NoneType]]]]

    def __init__(out self):
        self._jobs = ArcPointer(List[Optional[Thread[NoneType]]]())

    def spawn[W: Transfer, //](ref self, var job: W) raises Failure where W.Result == NoneType:
        # Reserve before handoff. A refused launch leaves an empty slot.
        var index = len(self._jobs[])
        self._jobs[].append(None)
        var thread = rebind_var[Thread[NoneType]](startthread(job^, ""))
        self._jobs[][index] = thread^

    def _join(deinit self) raises Failure:
        var first: Optional[Failure] = None
        for i in range(len(self._jobs[])):
            if self._jobs[][i]:
                try:
                    _ = self._jobs[][i].take().join("")
                except failure:
                    if not first:
                        first = failure^
        if first:
            raise first.take()


trait Body(Movable):
    def invoke(self, group: Group) raises Failure:
        ...


def scope[F: Body, //](body: F) raises Failure:
    var group = Group()
    try:
        body.invoke(group)
    finally:
        group^._join()


@fieldwise_init
struct Handle(Movable):
    var _join: Thread[NoneType]

    def join(deinit self) raises Failure:
        _ = self._join^.join("")


def start[W: Transfer, //](var job: W) raises Failure -> Handle where W.Result == NoneType:
    # Creation refusal destroys the unaccepted job through its ets adapter.
    return Handle(rebind_var[Thread[NoneType]](startthread(job^, "")))


@fieldwise_init
struct _Submitted[W: Transfer](FinishedJob):
    var job: Self.W

    def finish(deinit self, worker: Bool):
        # Only an accepted job reaches a worker. The ets broker owns posting.
        try:
            _ = self.job^.run().open("")
        except failure:
            report(failure)


def _pool() -> PoolShare:
    return PoolShare()


comptime _Workers = _Global["tsonic.platform.threads.workers", _pool]


def _workers() raises Failure -> Pointer[PoolShare, MutUntrackedOrigin]:
    try:
        # The process owns this root. Only the synchronized queue changes.
        return _Workers.get_or_create_ptr().unsafe_origin_cast[MutUntrackedOrigin]()
    except error:
        raise Failure(String(error), "")


def submit[W: Transfer, //](var job: W) raises Failure where W.Result == NoneType:
    var pool = _workers()
    var at = pool[].at
    var order = Order(_Submitted[W](job^))
    at[].lock.enter()
    # No worker can take a job before it is accepted. Refusal leaves
    # the order local so its captures are released outside the lock.
    var first = at[].queue.threads == 0
    if first and not _start(PoolShare(other=pool[])):
        at[].lock.leave()
        raise Failure("The system has no thread left", "")
    var more = at[].queue.add(order^)
    if more and not first and not _start(PoolShare(other=pool[])):
        at[].queue.threads -= 1
    at[].condition.one()
    at[].lock.leave()


@always_inline
def cell[T: Movable & Deinitable](ref place: Atomic[T]) -> ref[Change] Atomic[T]:
    """Several threads change these fields, so they are reached only through their address."""
    # The lock protocol restricts interior changes to atomic operations.
    return _lendstate(place)[]


trait _Gate(Movable, Deinitable):
    def __init__(out self):
        ...

    def held(self, thread: UInt64) -> Bool:
        ...

    def enter(ref self, thread: UInt64):
        ...

    def leave(ref self):
        ...


# futex(2) on Linux x64: the call, and what it is for.
comptime futexcall = 202
comptime futexwait: Int32 = 128
comptime futexwake: Int32 = 129
comptime attempts = 64


struct _Futex(_Gate):
    # The thread that has the lock, or 0.
    var owner: Atomic[UInt64]
    # Changes with each `leave` for which somebody waits.
    var turn: Atomic[Int32]
    var waiting: Atomic[Int32]

    def __init__(out self):
        self.owner = Atomic[UInt64](0)
        self.turn = Atomic[Int32](0)
        self.waiting = Atomic[Int32](0)

    def held(self, thread: UInt64) -> Bool:
        return cell(self.owner).load() == thread

    def enter(ref self, thread: UInt64):
        var free: UInt64 = 0
        if cell(self.owner).compare_exchange(free, thread):
            return
        self.wait(thread)

    @no_inline
    def wait(ref self, thread: UInt64):
        """Tries for a short time and then sleeps."""
        for _ in range(attempts):
            var free: UInt64 = 0
            if cell(self.owner).compare_exchange(free, thread):
                return
        _ = cell(self.waiting).fetch_add(1)
        while True:
            var turn = cell(self.turn).load()
            var free: UInt64 = 0
            if cell(self.owner).compare_exchange(free, thread):
                break
            _ = external_call["syscall", Int](futexcall, lend(self.turn), futexwait, turn, 0, 0, 0)
        _ = cell(self.waiting).fetch_sub(1)

    def leave(ref self):
        cell(self.owner).store(0)
        if cell(self.waiting).load() != 0:
            _ = cell(self.turn).fetch_add(1)
            _ = external_call["syscall", Int](futexcall, lend(self.turn), futexwake, Int32(1), 0, 0, 0)


struct _Unfair(_Gate):
    var owner: Atomic[UInt64]
    var lock: Atomic[UInt32]

    def __init__(out self):
        self.owner = Atomic[UInt64](0)
        self.lock = Atomic[UInt32](0)

    def held(self, thread: UInt64) -> Bool:
        return cell(self.owner).load() == thread

    def enter(ref self, thread: UInt64):
        external_call["os_unfair_lock_lock", NoneType](_lendstate(self.lock))
        cell(self.owner).store(thread)

    def leave(ref self):
        cell(self.owner).store(0)
        external_call["os_unfair_lock_unlock", NoneType](_lendstate(self.lock))


comptime Gate: _Gate = _Futex if CompilationTarget.is_linux() else _Unfair


def _counter() -> Atomic[UInt64]:
    return Atomic[UInt64](0)


comptime _Identities = _Global["tsonic.platform.threads.identities", _counter]


def _bind_identity(ref number: Atomic[UInt64]) raises Failure -> UInt64:
    var installed = cell(number).load()
    if installed != 0:
        return installed
    # The global owns the counter. All use of its pointee is atomic.
    try:
        var counter = _Identities.get_or_create_ptr()
        var last = counter[].load()
        while last != ~UInt64(0):
            var fresh = last + 1
            if counter[].compare_exchange(last, fresh):
                # A concurrent factory can win. Use the installed number then.
                if cell(number).compare_exchange(installed, fresh):
                    return fresh
                return installed
    except error:
        raise Failure(String(error), "")
    installed = cell(number).load()
    if installed != 0:
        return installed
    raise Failure("No mutex identities left", "")


struct _LockState(Movable):
    var _gate: Gate
    var _identity: Atomic[UInt64]

    def __init__(out self):
        self._gate = Gate()
        self._identity = Atomic[UInt64](0)

    def enter(ref self) -> Bool:
        var thread = external_call["pthread_self", UInt64]()
        if self._gate.held(thread):
            return False
        self._gate.enter(thread)
        return True

    def leave(ref self):
        self._gate.leave()


struct Lock(Movable):
    var _state: _LockState

    def __init__(out self):
        self._state = _LockState()

    @always_inline
    def enter[O: ImmOrigin](ref[O] self) raises Failure -> Grant[O]:
        if not self._state.enter():
            raise Failure("The lock is already held", "")
        return Grant[O](Pointer(to=self))


struct Grant[O: ImmOrigin](Movable):
    var _lock: Pointer[Lock, Self.O]
    var _held: Bool

    @always_inline
    def __init__(out self, lock: Pointer[Lock, Self.O]):
        self._lock = lock
        self._held = True

    @always_inline
    def leave(mut self):
        if self._held:
            self._lock[]._state.leave()
            self._held = False

    @always_inline
    def __deinit__(deinit self):
        if self._held:
            self._lock[]._state.leave()


struct WaitSet(Movable):
    var _lock: SleepingLock
    var _changed: Signal
    var _identity: Atomic[UInt64]

    def __init__(out self):
        self._lock = SleepingLock()
        self._changed = Signal()
        self._identity = Atomic[UInt64](0)

    def wait[O: ImmOrigin](ref self, mut grant: Grant[O]) raises Failure -> Bool:
        ref lock = grant._lock[]._state
        var thread = external_call["pthread_self", UInt64]()
        if not grant._held or not lock._gate.held(thread):
            raise Failure("The caller does not hold the lock", "")
        var number = _bind_identity(lock._identity)
        # Notifications take this same lock until pthread_cond_wait enrolls us.
        self._lock.enter()
        var first = cell(self._identity).load()
        if first == 0:
            cell(self._identity).store(number)
        elif first != number:
            self._lock.leave()
            return False
        lock.leave()
        var status = self._changed.wait(self._lock)
        self._lock.leave()
        lock._gate.enter(thread)
        if status != 0:
            raise Failure("Cannot wait on the condition", "")
        return True

    def notifyOne(self):
        self._lock.enter()
        self._changed.one()
        self._lock.leave()

    def notifyAll(self):
        self._lock.enter()
        self._changed.all()
        self._lock.leave()
