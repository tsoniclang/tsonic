from .loop import Executor
from std.ffi import external_call
from tsonic_runtime.inbox import Condition as Signal, Lock as SleepingLock, InboxShare, Token
from tsonic_runtime.mutex import Gate
from tsonic_runtime.callback import Callback
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop
from tsonic_runtime.mutex import Guard, Mutex, WaitSet as BoundWaitSet, waitset
from tsonic_runtime.place import Read, lendmut
from tsonic_runtime.pool import FinishedJob, Thread, startthread
from tsonic_runtime.task import Outcome, Pending, Transfer, post


@fieldwise_init
struct Condition[T: Movable](Movable, Deinitable):
    var waiters: BoundWaitSet

    def wait[exposed: Bool, //](self, mut g: Guard[Self.T, Read, exposed]) raises Failure:
        self.waiters.wait(g)

    def signal(self):
        self.waiters.signal()

    def signalAll(self):
        self.waiters.signal_all()


def condition[T: Movable, exposed: Bool, //](
    ref mutex: Mutex[T, exposed]
) raises Failure -> Condition[T]:
    return Condition[T](waitset(mutex))


struct Group(Movable, Deinitable):
    # Only the invoking body can use this token. A worker never receives it.
    var _jobs: List[Optional[Thread[NoneType]]]

    def __init__(out self):
        self._jobs = {}

    def spawn[W: Transfer, //](ref self, var job: W) raises Failure where W.Result == NoneType:
        # Reserve before handoff. A refused launch leaves an empty slot.
        var index = len(self._jobs)
        lendmut(self._jobs)[].append(None)
        var thread = startthread(job^, "")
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
    return Handle(startthread(job^, ""))


@fieldwise_init
struct _Pooled[W: Transfer](FinishedJob):
    var job: Self.W
    var inbox: InboxShare
    var token: Token

    def finish(deinit self, worker: Bool):
        if worker:
            # Do not turn an already owned failure into new text.
            post(self.inbox, self.token, self.job^.run())
        else:
            post(self.inbox, self.token, Outcome[NoneType](error="The system has no thread left"))


def pooled[W: Transfer, //](executor: Executor, var job: W) -> Pending[NoneType] where W.Result == NoneType:
    ref loop = executor.state[].wake[]
    var result = Pending[NoneType](loop)
    var inbox = InboxShare(other=loop.outside.value().inbox)
    loop.submit(_Pooled[W](job^, inbox^, result.token.value()))
    return result^


struct Lock(Movable):
    var _gate: Gate

    def __init__(out self):
        self._gate = Gate()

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

    def __init__(out self):
        self._lock = SleepingLock()
        self._changed = Signal()

    def wait(self, ref lock: Lock) raises Failure:
        var thread = external_call["pthread_self", UInt64]()
        if not lock._gate.held(thread):
            raise Failure("The caller does not hold the lock", "")
        # Notifications take this same lock until pthread_cond_wait enrolls us.
        self._lock.enter()
        lock.leave()
        var status = self._changed.wait(self._lock)
        self._lock.leave()
        lock._gate.enter(thread)
        if status != 0:
            raise Failure("Cannot wait on the condition", "")

    def notifyOne(self):
        self._lock.enter()
        self._changed.one()
        self._lock.leave()

    def notifyAll(self):
        self._lock.enter()
        self._changed.all()
        self._lock.leave()
