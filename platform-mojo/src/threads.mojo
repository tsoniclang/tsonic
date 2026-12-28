from tsonic_runtime.callback import Callback
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop
from tsonic_runtime.mutex import Guard, Mutex, WaitSet, waitset
from tsonic_runtime.place import Read, lendmut
from tsonic_runtime.pool import Thread, startthread
from tsonic_runtime.task import Outcome, Transfer


@fieldwise_init
struct Condition[T: Movable](Movable, Deinitable):
    var waiters: WaitSet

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


@fieldwise_init
struct _GroupJob[W: Transfer](Transfer):
    comptime Result = NoneType
    var job: Self.W

    def run(deinit self) -> Outcome[NoneType]:
        try:
            _ = self.job^.run().open("")
            return Outcome[NoneType](None)
        except failure:
            return Outcome[NoneType](failure=failure^)


struct Group(Movable, Deinitable):
    # Only the invoking body can use this token. A worker never receives it.
    var _jobs: List[Optional[Thread[NoneType]]]

    def __init__(out self):
        self._jobs = {}

    def spawn[W: Transfer, //](ref self, var job: W) raises Failure where W.Result == NoneType:
        # Reserve before handoff. A refused launch leaves an empty slot.
        var index = len(self._jobs)
        lendmut(self._jobs)[].append(None)
        var thread = startthread(_GroupJob[W](job^), "")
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
