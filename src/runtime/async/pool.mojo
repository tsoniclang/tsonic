# Threads for work that blocks. The pool is a block that lives as long as the loop or one of its threads.

from std.atomic import Atomic
from std.ffi import external_call
from std.memory.alloc import unsafe_alloc

from .inbox import Condition, Drop, Lock, Raw
from .task import Sender, Work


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


struct Order(Movable):
    """The queue owns one job until it runs or the closed pool drops it."""

    var at: Raw
    var run: def(Raw, Bool) thin -> None
    var drop: Drop

    def __init__[J: FinishedJob](out self, var job: J):
        # The queue pairs one allocation with the run and drop functions for J.
        var at = unsafe_alloc[J](1)
        at.unsafe_write(job^)
        self.at = at.unsafe_bitcast[NoneType]()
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
        if self.first == len(self.orders):
            self.orders.clear()
            self.first = 0
        return order^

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


struct PoolShare(Movable):
    """One of the owners of a pool."""

    var at: Pointer[Pool, MutUntrackedOrigin]

    def __init__(out self):
        # Workers require a stable pool address.
        self.at = unsafe_alloc[Pool](1)
        self.at.unsafe_write(Pool())

    def __init__(out self, *, at: Raw):
        # The thread entry receives the pool pointer passed to pthread_create.
        self.at = at.unsafe_bitcast[Pool]()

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
        var thread: UInt64 = 0
        _ = self.at[].owners.fetch_add(1)
        # The pool outlives every worker started with this argument.
        var error = external_call["pthread_create", Int32](Pointer(to=thread), Int(0), serve, self.at.unsafe_bitcast[NoneType]())
        if error == 0:
            _ = external_call["pthread_detach", Int32](thread)
            return
        # Another worker can take the job. With none, fail it outside the lock.
        _ = self.at[].owners.fetch_sub(1)
        self.at[].lock.enter()
        self.at[].queue.threads -= 1
        var order: Optional[Order] = None
        if self.at[].queue.threads == 0:
            order = self.at[].queue.next()
        self.at[].lock.leave()
        if order:
            order.take().finish(worker=False)

    def close(self):
        """Work that has not begun is released, and nobody waits for the rest."""
        var left = List[Optional[Order]]()
        self.at[].lock.enter()
        self.at[].queue.closed = True
        swap(left, self.at[].queue.orders)
        self.at[].queue.first = 0
        self.at[].condition.all()
        self.at[].lock.leave()
        _ = left^


def serve(at: Raw) abi(.c) -> Raw:
    """A thread of the pool, until the loop ends. Each use goes through the address: no reference lives across the lock."""
    var share = PoolShare(at=at)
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
            share.at[].condition.wait(share.at[].lock)
            share.at[].queue.idle -= 1
    share.at[].lock.leave()
    _ = share^
    return at
