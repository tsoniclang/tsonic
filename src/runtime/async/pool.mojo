# Threads for work that blocks. The pool is a block that lives as long as the loop or one of its threads.

from std.atomic import Atomic
from std.ffi import external_call
from std.memory.alloc import unsafe_alloc
from std.os import abort

from .inbox import Condition, Drop, Lock, Raw
from .fault import Failure
from .shared import Shared
from .task import Outcome, Sender, Transfer, Work


comptime most = 4


trait FinishedJob(Deinitable, Movable):
    def finish(deinit self, worker: Bool):
        ...


struct Job[W: Work](FinishedJob):
    var work: Self.W
    var sender: Sender[Self.W.Result]

    def __init__(out self, var work: Self.W, var sender: Sender[Self.W.Result]):
        self.work = work^
        self.sender = sender^

    def finish(deinit self, worker: Bool):
        if not worker:
            self.sender^.fail("The system has no thread left")
            return
        try:
            self.sender^.send(self.work^.run())
        except error:
            self.sender^.fail(String(error))


def _pack[J: FinishedJob](var job: J) -> Raw:
    # The queue and thread entry both pair this allocation with runjob[J] or dropjob[J].
    var at = unsafe_alloc[J](1)
    at.unsafe_write(job^)
    return at.unsafe_bitcast[NoneType]()


struct Order(Movable):
    """The queue owns one job until it runs or the closed pool drops it."""

    var at: Raw
    var run: def(Raw, Bool) thin -> None
    var drop: Drop

    def __init__[J: FinishedJob](out self, var job: J):
        self.at = _pack(job^)
        self.run = runjob[J]
        self.drop = dropjob[J]

    def __deinit__(deinit self):
        self.drop(self.at)

    def finish(deinit self, *, worker: Bool):
        self.run(self.at, worker)


def runjob[J: FinishedJob](at: Raw, worker: Bool):
    # A dequeued job moves to the worker and leaves an empty allocation.
    var job = at.unsafe_bitcast[J]()
    var value = job.unsafe_take_pointee()
    job.unsafe_free()
    value^.finish(worker)


def dropjob[J: FinishedJob](at: Raw):
    # Only a job that never ran still owns its payload.
    var job = at.unsafe_bitcast[J]()
    job.unsafe_deinit_pointee()
    job.unsafe_free()


def _entry[J: FinishedJob](at: Raw) abi(.c) -> Raw:
    runjob[J](at, True)
    # Detached workers have no reader of their native return token.
    return at


def _start[J: FinishedJob](var job: J) -> Bool:
    var at = _pack(job^)
    var thread: UInt64 = 0
    # Only a successful create passes the initialized J to the matching entry.
    if external_call["pthread_create", Int32](Pointer(to=thread), Int(0), _entry[J], at) != 0:
        dropjob[J](at)
        return False
    # This is our fresh joinable thread. No other code receives the native id.
    if external_call["pthread_detach", Int32](thread) != 0:
        abort("Cannot detach a started worker")
    return True


struct _Completion[T: Deinitable & Movable](Movable):
    var lock: Lock
    var changed: Condition
    var ready: Optional[Outcome[Self.T]]

    def __init__(out self):
        self.lock = Lock()
        self.changed = Condition()
        self.ready = None


@fieldwise_init
struct Thread[T: Deinitable & Movable](Movable):
    """The sole join right. The worker can finish after this owner ends."""

    var state: Shared[_Completion[Self.T], True]

    def join(deinit self, place: StaticString) raises Failure -> Self.T:
        var block = self.state.block
        block[].value.lock.enter()
        while not block[].value.ready:
            _ = block[].value.changed.wait(block[].value.lock)
        var result = block[].value.ready.take()
        block[].value.lock.leave()
        _ = self.state^
        return result^.open(place)


@fieldwise_init
struct _Dedicated[W: Transfer](FinishedJob):
    var work: Self.W
    var state: Shared[_Completion[Self.W.Result], True]

    def finish(deinit self, worker: Bool):
        # Creation refusal drops the untouched job without entering this method.
        var outcome = self.work^.run()
        var block = self.state.block
        block[].value.lock.enter()
        block[].value.ready = outcome^
        block[].value.changed.one()
        block[].value.lock.leave()
        _ = self.state^


def startthread[W: Transfer](var work: W, place: StaticString) raises Failure -> Thread[W.Result]:
    var state = Shared[_Completion[W.Result], True](_Completion[W.Result]())
    if not _start(_Dedicated[W](work^, state.copy())):
        raise Failure("The system has no thread left", place)
    return Thread[W.Result](state^)


struct Queue(Movable):
    """What the lock of the pool protects."""

    # In the order in which they came. Those before `first` are taken.
    var orders: List[Optional[Order]]
    var first: Int
    var threads: Int
    var idle: Int
    var closed: Bool

    def __init__(out self):
        self.orders = {}
        self.first = 0
        self.threads = 0
        self.idle = 0
        self.closed = False

    def next(mut self) -> Optional[Order]:
        """The next order, or nothing."""
        if self.first == len(self.orders):
            return None
        var order = self.orders[self.first].take()
        self.first += 1
        var remaining = len(self.orders) - self.first
        if self.first >= remaining:
            # Every destination is already empty. No job can end under the lock.
            for i in range(remaining):
                var pending = self.orders[self.first + i].take()
                self.orders[i] = pending^
            self.orders.shrink(remaining)
            self.first = 0
        return order^

    def drain(mut self) -> List[Optional[Order]]:
        """Detach all orders together. Already claimed entries are empty."""
        var left = List[Optional[Order]]()
        swap(left, self.orders)
        self.first = 0
        return left^

    def add(mut self, var order: Order) -> Bool:
        """Whether one more thread is needed. It is counted already."""
        self.orders.append(order^)
        var more = len(self.orders) - self.first > self.idle and self.threads < most
        if more:
            self.threads += 1
        return more


struct Pool(Movable):
    """The parts change at different times, so nothing gets the whole of it as `mut self`. Mojo can pass such an input by its
    value and write all of it back afterwards, also a count that another thread has changed in between."""

    var lock: Lock
    var condition: Condition
    var owners: Atomic[Int32]
    var queue: Queue

    def __init__(out self):
        self.lock = Lock()
        self.condition = Condition()
        self.owners = Atomic[Int32](1)
        self.queue = Queue()


struct PoolShare(FinishedJob):
    """One of the owners of a pool."""

    var at: Pointer[Pool, MutUntrackedOrigin]

    def __init__(out self):
        # Workers require a stable pool address.
        self.at = unsafe_alloc[Pool](1)
        self.at.unsafe_write(Pool())

    def __init__(out self, *, other: Self):
        _ = other.at[].owners.fetch_add(1)
        self.at = other.at

    def __deinit__(deinit self):
        if self.at[].owners.fetch_sub(1) == 1:
            # Only the owning handle destroys the pool after workers leave.
            self.at.unsafe_deinit_pointee()
            self.at.unsafe_free()

    def add[W: Work](self, var work: W, var sender: Sender[W.Result]):
        self.submit(Job[W](work^, sender^))

    def submit[J: FinishedJob](self, var job: J):
        var order = Order(job^)
        self.at[].lock.enter()
        var more = self.at[].queue.add(order^)
        self.at[].condition.one()
        self.at[].lock.leave()
        if more:
            self.start()

    def start(self):
        if not _start(PoolShare(other=self)):
            self.refused()

    def refused(self):
        # A second submitter may already have reserved another start.
        # Only the last refusal leaves the entire suffix without a worker.
        var left = List[Optional[Order]]()
        self.at[].lock.enter()
        self.at[].queue.threads -= 1
        if self.at[].queue.threads == 0:
            left = self.at[].queue.drain()
        self.at[].lock.leave()
        for i in range(len(left)):
            if left[i]:
                left[i].take().finish(worker=False)

    def close(self):
        """Work that has not begun is released, and nobody waits for the rest."""
        self.at[].lock.enter()
        self.at[].queue.closed = True
        var left = self.at[].queue.drain()
        self.at[].condition.all()
        self.at[].lock.leave()
        _ = left^

    def finish(deinit self, worker: Bool):
        """One pool worker. No reference to the queue lives across the lock."""
        var share = self^
        share.at[].lock.enter()
        while True:
            var order = share.at[].queue.next()
            if order:
                share.at[].lock.leave()
                order.take().finish(worker=True)
                share.at[].lock.enter()
            elif share.at[].queue.closed:
                break
            else:
                share.at[].queue.idle += 1
                _ = share.at[].condition.wait(share.at[].lock)
                share.at[].queue.idle -= 1
        share.at[].lock.leave()
        _ = share^
