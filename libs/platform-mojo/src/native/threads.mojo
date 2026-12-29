from std.atomic import Atomic
from std.ffi import _Global, external_call
from tsonic_runtime.inbox import Condition as Signal, Lock as SleepingLock
from tsonic_runtime.mutex import Gate, cell, _bind_identity
from tsonic_runtime.callback import Callback
from tsonic_runtime.fault import Failure, report
from tsonic_runtime.loop import Loop
from tsonic_runtime.place import lendmut
from tsonic_runtime.pool import FinishedJob, Order, PoolShare, Thread, _start, startthread
from tsonic_runtime.task import Transfer


struct Group(Movable, Deinitable):
    # Only the invoking body can use this token. A worker never receives it.
    var _jobs: List[Optional[Thread[NoneType]]]

    def __init__(out self):
        self._jobs = {}

    def spawn[W: Transfer, //](ref self, var job: W) raises Failure where W.Result == NoneType:
        # Reserve before handoff. A refused launch leaves an empty slot.
        var index = len(self._jobs)
        lendmut(self._jobs)[].append(None)
        var thread = rebind_var[Thread[NoneType]](startthread(job^, ""))
        lendmut(self._jobs)[][index] = thread^

    def _join(deinit self) raises Failure:
        var first: Optional[Failure] = None
        for i in range(len(self._jobs)):
            if self._jobs[i]:
                try:
                    _ = self._jobs[i].take().join("")
                except failure:
                    if not first:
                        first = failure^
        if first:
            raise first.take()


trait Body(Callback):
    def invoke(self, mut loop: Loop, group: Group) raises Failure:
        ...


def scope[F: Body, //](mut loop: Loop, body: F) raises Failure:
    var group = Group()
    try:
        body.invoke(loop, group)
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


struct Lock(Movable):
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


struct WaitSet(Movable):
    var _lock: SleepingLock
    var _changed: Signal
    var _identity: Atomic[UInt64]

    def __init__(out self):
        self._lock = SleepingLock()
        self._changed = Signal()
        self._identity = Atomic[UInt64](0)

    def wait(ref self, ref lock: Lock) raises Failure -> Bool:
        var thread = external_call["pthread_self", UInt64]()
        if not lock._gate.held(thread):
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
