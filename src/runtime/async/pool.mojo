# Threads for work that blocks. The pool is a block that lives as long as the loop or one of its threads.

from std.atomic import Atomic
from std.ffi import _Global, _get_global_or_null, external_call
from std.sys import CompilationTarget
from std.memory import ArcPointer
from std.memory.alloc import unsafe_alloc
from std.os import abort

from .inbox import Condition, Drop, Lock, Raw
from .fault import Failure, report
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
    var failure = retirethread()
    if failure:
        report(failure.value())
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


struct Publication[T: Deinitable & Movable](Movable):
    """One worker writes one outcome. The owner polls or waits for it."""

    var lock: Lock
    var ready: Optional[Outcome[Self.T]]

    def __init__(out self):
        self.lock = Lock()
        self.ready = None

    def publish(self, var outcome: Outcome[Self.T]):
        self.lock.enter()
        # All access to the slot is under this lock. No loan escapes it.
        var slot = Pointer(to=self.ready).unsafe_mut_cast[True]()
        slot[] = outcome^
        self.lock.leave()

    def poll(self) -> Optional[Outcome[Self.T]]:
        self.lock.enter()
        var result = Optional[Outcome[Self.T]]()
        if self.ready:
            # The owner alone may remove the outcome, under the same lock.
            var slot = Pointer(to=self.ready).unsafe_mut_cast[True]()
            result = slot[].take()
        self.lock.leave()
        return result^

    def wait(self, changed: Condition) -> Outcome[Self.T]:
        self.lock.enter()
        while not self.ready:
            _ = changed.wait(self.lock)
        # The sole joiner observed a ready slot while holding the lock.
        var slot = Pointer(to=self.ready).unsafe_mut_cast[True]()
        var result = slot[].take()
        self.lock.leave()
        return result^


struct _Completion[T: Deinitable & Movable](Movable):
    var cell: Publication[Self.T]
    var changed: Condition

    def __init__(out self):
        self.cell = Publication[Self.T]()
        self.changed = Condition()


@fieldwise_init
struct Thread[T: Deinitable & Movable](Movable):
    """The sole join right. The worker can finish after this owner ends."""

    var state: ArcPointer[_Completion[Self.T]]

    def join(deinit self, place: StaticString) raises Failure -> Self.T:
        var block = self.state.ptr()
        var result = block[].cell.wait(block[].changed)
        _ = self.state^
        return result^.open(place)


@fieldwise_init
struct _Dedicated[W: Transfer](FinishedJob):
    var work: Self.W
    var state: ArcPointer[_Completion[Self.W.Result]]

    def finish(deinit self, worker: Bool):
        # Creation refusal drops the untouched job without entering this method.
        var outcome = self.work^.run()
        # A join observes the end of the thread-local claims as well as the job.
        var failure = retirethread()
        if failure:
            outcome = Outcome[Self.W.Result](failure=failure.take())
        var block = self.state.ptr()
        block[].cell.publish(outcome^)
        block[].changed.one()
        _ = self.state^


def startthread[W: Transfer](var work: W, place: StaticString) raises Failure -> Thread[W.Result]:
    var state = ArcPointer[_Completion[W.Result]](_Completion[W.Result]())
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


# One registry per native thread. The key is process-wide and is never recycled.
comptime _Key = Scalar[DType.uint32 if CompilationTarget.is_linux() else DType.uint64]
comptime _KeyName = "tsonic_runtime.pool.thread_storage"


comptime _Retire = def(Raw) thin -> Optional[Failure]


@fieldwise_init
struct _ThreadCell(Movable):
    var number: Int
    var at: Raw
    var end: _Retire


struct _Registry(Movable):
    var cells: List[_ThreadCell]

    def __init__(out self):
        self.cells = {}

    def publish(mut self, number: Int):
        # A recursive factory may have published other types first.
        for i in range(len(self.cells)):
            if self.cells[i].number == number:
                var ready = self.cells.pop(i)
                self.cells.append(ready^)
                return
        abort("Missing thread storage reservation")

    def drain(deinit self) -> Optional[Failure]:
        var pending: Optional[Failure] = None
        while len(self.cells):
            var cell = self.cells.pop()
            var failure = cell.end(cell.at)
            if failure:
                pending = failure^
        return pending^


struct _ThreadKey(Movable):
    var key: _Key
    var status: Int32

    def __init__(out self):
        var key: _Key = 0
        # Keep the initialized key for all worker, application and foreign threads.
        var status = external_call["pthread_key_create", Int32](Pointer(to=key), _foreignend)
        self.key = key
        self.status = status

    def current(self) -> Optional[Raw]:
        return external_call["pthread_getspecific", Optional[Raw]](self.key)

    def install(self, at: Optional[Raw]) -> Bool:
        return external_call["pthread_setspecific", Int32](self.key, at) == 0


def _newkey() -> _ThreadKey:
    return _ThreadKey()


comptime _Storage = _Global[_KeyName, _newkey]


def _close(key: Pointer[_ThreadKey, MutUntrackedOrigin], at: Raw) -> Optional[Failure]:
    # Replace the live registry with an address that cannot be a registry.
    # Its identity closes admission even when release calls back into the library.
    var closed = key.unsafe_bitcast[NoneType]()
    if at == closed:
        return None
    if not key[].install(closed):
        abort("Cannot close thread storage")
    # Only the thread owning this key can consume its registry.
    var cells = at.unsafe_bitcast[_Registry]()
    var registry = cells.unsafe_take_pointee()
    cells.unsafe_free()
    var pending = registry^.drain()
    if not key[].install(None):
        abort("Cannot clear thread storage")
    return pending^


def _foreignend(at: Raw) abi(.c):
    # pthread clears the association before calling the destructor.
    var key = _get_global_or_null(_KeyName)
    if not key:
        abort("Missing thread storage key")
    var failure = _close(key.value().unsafe_bitcast[_ThreadKey](), at)
    if failure:
        report(failure.value())


def retirethread() -> Optional[Failure]:
    """Close only a registry that this native thread actually opened."""
    var raw = _get_global_or_null(_KeyName)
    if raw:
        # The one global with this key is the immutable, process-wide key record.
        var key = raw.value().unsafe_bitcast[_ThreadKey]()
        if key[].status == 0:
            var at = key[].current()
            if at:
                return _close(key, at.value())
    return None


def _registry(place: StaticString) raises Failure -> Pointer[_Registry, MutUntrackedOrigin]:
    var key: Pointer[_ThreadKey, MutUntrackedOrigin]
    try:
        key = _Storage.get_or_create_ptr()
    except error:
        raise Failure(String(error), place)
    if key[].status != 0:
        raise Failure("Cannot create a thread storage key", place)
    var at = key[].current()
    if at:
        if at.value() == key.unsafe_bitcast[NoneType]():
            raise Failure("Thread storage is closing", place)
        # This key admits only initialized registries and the closing sentinel above.
        return at.value().unsafe_bitcast[_Registry]()
    var cells = unsafe_alloc[_Registry](1)
    cells.unsafe_write(_Registry())
    if not key[].install(cells.unsafe_bitcast[NoneType]()):
        cells.unsafe_deinit_pointee()
        cells.unsafe_free()
        raise Failure("Cannot install thread storage", place)
    return cells


def _dropcell[T: Deinitable](at: Raw) -> Optional[Failure]:
    # Each entry stores this function with the original, fully initialized T.
    var cell = at.unsafe_bitcast[T]()
    cell.unsafe_deinit_pointee()
    cell.unsafe_free()
    return None


def threadstate[T: Defaultable & Deinitable & Movable](
    number: Int, place: StaticString, end: _Retire = _dropcell[T]
) raises Failure -> Pointer[T, MutUntrackedOrigin]:
    """The matching end consumes and frees one initialized T. The list can move during a factory call."""
    var registry = _registry(place)
    for i in range(len(registry[].cells)):
        if registry[].cells[i].number == number:
            # Each closed type has one number and one generated slot type.
            return registry[].cells[i].at.unsafe_bitcast[T]()
    var at = unsafe_alloc[T](1)
    at.unsafe_write(T())
    registry[].cells.append(_ThreadCell(number, at.unsafe_bitcast[NoneType](), end))
    return at


def publishthread(number: Int):
    # The successful caller owns the reservation on this same thread.
    var raw = _get_global_or_null(_KeyName)
    if raw:
        var key = raw.value().unsafe_bitcast[_ThreadKey]()
        var at = key[].current()
        if at and at.value() != raw.value():
            at.value().unsafe_bitcast[_Registry]()[].publish(number)
            return
    abort("Missing thread storage registry")
