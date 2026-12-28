# Shared 26. Slot keys are supplied by the checked caller. They are local
# to the process, actual thread or particular executor selected at reserve.
from std.ffi import _Global, external_call
from std.memory.alloc import unsafe_alloc
from tsonic_runtime.block import Block
from tsonic_runtime.fault import Failure, report
from tsonic_runtime.inbox import Lock, Raw
from tsonic_runtime.poller import Kernel
from tsonic_runtime.place import lendmut
from tsonic_runtime.pool import publishthread, threadstate, retirethread
from tsonic_runtime.task import Transfer
from .allocation import Allocation
from .threads import Lock as Grant


@fieldwise_init
struct _Job[J: Transfer](Movable):
    # A job with no captured data still needs a stable identity.
    var present: Bool
    var action: Self.J


def _retire[J: Transfer](at: Raw) raises Failure:
    # The pointer and the consuming function were registered together.
    var ptr = at.unsafe_bitcast[_Job[J]]()
    var job = ptr.unsafe_take_pointee()
    ptr.unsafe_free()
    _ = job.action^.run().open("")


struct _End(Movable):
    var at: Raw
    var run: def(Raw) raises Failure thin -> None

    def __init__[J: Transfer](out self, var job: J):
        # Nonempty storage of the exact wrapper type, consumed by _retire.
        var ptr = unsafe_alloc[_Job[J]](1)
        ptr.unsafe_write(_Job[J](True, job^))
        self.at = ptr.unsafe_bitcast[NoneType]()
        self.run = _retire[J]


struct _Cell[H: Movable, T: Movable](Movable, Defaultable):
    var gate: Grant
    var id: Optional[Allocation[Self.H, Self.T]]
    var on_exit: Optional[_End]

    def __init__(out self):
        self.gate = Grant()
        self.id = None
        self.on_exit = None

    def __deinit__(deinit self):
        # The existing pthread key retires thread cells in publication order,
        # last first, for native workers and for threads created elsewhere.
        if self.on_exit:
            var end = self.on_exit.take()
            try:
                end.run(end.at)
            except error:
                report(error)


@fieldwise_init
struct _Entry(Movable):
    var key: UInt32
    var cell: Block


struct _Registry(Movable):
    var lock: Lock
    var entries: List[_Entry]

    def __init__(out self):
        self.lock = Lock()
        self.entries = {}

    def reserve[H: Movable, T: Movable](ref self, key: UInt32) -> Pointer[_Cell[H, T], MutUntrackedOrigin]:
        self.lock.enter()
        for entry in self.entries:
            if entry.key == key:
                # The raw contract fixes the two types for this scope and key.
                var found = entry.cell.at.unsafe_bitcast[_Cell[H, T]]()
                self.lock.leave()
                return found
        var storage = Block(_Cell[H, T]())
        var result = storage.at.unsafe_bitcast[_Cell[H, T]]()
        lendmut(self.entries)[].append(_Entry(key, storage^))
        self.lock.leave()
        return result


def _process() -> Pointer[_Registry, MutUntrackedOrigin]:
    # Permanent process roots outlive the driver and every detached reader.
    var table = unsafe_alloc[_Registry](1)
    table.unsafe_write(_Registry())
    return table.unsafe_origin_cast[MutUntrackedOrigin]()


comptime _Process = _Global["tsonic.platform.process.slots", _process]


struct ProcessReservation[H: Movable, T: Movable](Movable):
    comptime Id = Allocation[Self.H, Self.T]
    comptime Cell = Pointer[_Cell[Self.H, Self.T], MutUntrackedOrigin]
    var _cell: Self.Cell
    var _held: Bool

    def __init__(out self, cell: Self.Cell) raises Failure:
        if not cell[].gate.enter():
            raise Failure("Recursive slot initialization", "")
        self._cell = cell
        self._held = not cell[].id
        if not self._held:
            cell[].gate.leave()

    def __deinit__(deinit self):
        # Partial construction leaves the slot vacant and permits a retry.
        if self._held:
            self._cell[].gate.leave()

    def current(self) -> Optional[Self.Id]:
        return self._cell[].id.copy()

    def publish(deinit self, id: Self.Id):
        self._cell[].id = id
        self._cell[].gate.leave()


def reserve_process[H: Movable, T: Movable, //, S: AnyType](
    scope: S, key: UInt32
) raises Failure -> ProcessReservation[H, T]:
    var table: Pointer[_Registry, MutUntrackedOrigin]
    try:
        table = _Process.get_or_create_ptr()[]
    except error:
        raise Failure(String(error), "")
    return ProcessReservation[H, T](table[].reserve[H, T](key))


struct _State(Movable):
    var slots: _Registry
    var ends: List[_End]
    var closed: Bool
    var bell: Int32

    def __init__(out self):
        self.slots = _Registry()
        self.ends = {}
        self.closed = False
        self.bell = Kernel.openbell()

    def __deinit__(deinit self):
        _ = external_call["close", Int32](self.bell)


trait Entry(Movable):
    def invoke(deinit self, executor: Executor) raises Failure:
        ...


struct Executor(Movable):
    var state: Pointer[_State, MutUntrackedOrigin]

    def __init__(out self):
        # Reservation pointers stay valid if the driver moves this owner.
        self.state = unsafe_alloc[_State](1)
        self.state.unsafe_write(_State())

    def __deinit__(deinit self):
        self.state.unsafe_deinit_pointee()
        self.state.unsafe_free()

    def wake(self):
        Kernel.ring(self.state[].bell)

    def enter[F: Entry, //](self, var body: F) raises Failure:
        body^.invoke(self)

    def close(mut self) raises Failure:
        if self.state[].closed:
            return
        self.state[].closed = True
        var pending: Optional[Failure] = None
        while len(self.state[].ends):
            var end = self.state[].ends.pop()
            try:
                end.run(end.at)
            except error:
                pending = error^
        if pending:
            raise pending.take()


def end_thread():
    retirethread()


@fieldwise_init
struct Reservation[H: Movable, T: Movable](Movable):
    var _grant: ProcessReservation[Self.H, Self.T]
    var _executor: Optional[Pointer[_State, MutUntrackedOrigin]]
    var _key: UInt32

    def current(self) -> Optional[Allocation[Self.H, Self.T]]:
        return self._grant.current()

    def publish[J: Transfer, //](
        deinit self, id: Allocation[Self.H, Self.T], var retire: J
    ) where J.Result == NoneType:
        var end = _End(retire^)
        if self._executor:
            self._executor.value()[].ends.append(end^)
        else:
            self._grant._cell[].on_exit = end^
            publishthread(Int(self._key))
        self._grant^.publish(id)


def reserve_thread[H: Movable, T: Movable, //, S: AnyType](
    scope: S, key: UInt32
) raises Failure -> Reservation[H, T]:
    var slot = threadstate[_Cell[H, T]](Int(key), "")
    return Reservation[H, T](ProcessReservation[H, T](slot), None, key)


def reserve_executor[H: Movable, T: Movable, //, S: AnyType](
    executor: Executor, scope: S, key: UInt32
) raises Failure -> Reservation[H, T]:
    if executor.state[].closed:
        raise Failure("The executor has closed", "")
    var slot = executor.state[].slots.reserve[H, T](key)
    # Leave room for every nested, still uncommitted initializer.
    executor.state[].ends.reserve(len(executor.state[].slots.entries))
    return Reservation[H, T](ProcessReservation[H, T](slot), executor.state, key)
