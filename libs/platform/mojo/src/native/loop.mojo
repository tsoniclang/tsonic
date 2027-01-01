# Shared 26. Slot keys are supplied by the checked caller. They are local
# to the process, actual thread or particular executor selected at reserve.
from std.atomic import Atomic, Ordering
from std.collections.string.string_span import _get_kgen_string
from std.memory import ArcPointer
from std.memory.alloc import unsafe_alloc
from std.os import abort
from std.sys import align_of
from tsonic_runtime.block import Block
from tsonic_runtime.fault import Failure
from tsonic_runtime.inbox import Raw
from tsonic_runtime.pool import publishthread, threadstate, retirethread
from .allocation import Allocation
from .threads import _LockState


@fieldwise_init
struct _Job[J: Entry](Movable):
    # A job with no captured data still needs a stable identity.
    var present: Bool
    var action: Self.J

    def retire(deinit self, executor: Executor) raises Failure:
        self.action^.invoke(executor)


def _retire[J: Entry](at: Raw, executor: Executor) raises Failure:
    # The pointer and the consuming function were registered together.
    var ptr = at.unsafe_bitcast[_Job[J]]()
    var job = ptr.unsafe_take_pointee()
    ptr.unsafe_free()
    job^.retire(executor)


struct _End(Movable):
    var at: Raw
    var run: def(Raw, Executor) raises Failure thin -> None

    def __init__[J: Entry](out self, var job: J):
        # Nonempty storage of the exact wrapper type, consumed by _retire.
        var ptr = unsafe_alloc[_Job[J]](1)
        ptr.unsafe_write(_Job[J](True, job^))
        self.at = ptr.unsafe_bitcast[NoneType]()
        self.run = _retire[J]


struct _Cell[H: Movable, T: Movable](Movable, Defaultable):
    var busy: Bool
    var id: Optional[Allocation[Self.H, Self.T]]
    var on_exit: Optional[_End]

    def __init__(out self):
        self.busy = False
        self.id = None
        self.on_exit = None


def _end_cell[H: Movable, T: Movable](at: Raw) -> Optional[Failure]:
    # The thread registry supplies the matching cell once, with admission closed.
    var ptr = at.unsafe_bitcast[_Cell[H, T]]()
    var cell = ptr.unsafe_take_pointee()
    ptr.unsafe_free()
    if cell.on_exit:
        var end = cell.on_exit.take()
        try:
            # A checked thread job needs no executor. The input has the form of every kept job.
            end.run(end.at, Executor())
        except error:
            return error^
    return None


@fieldwise_init
struct _Entry(Movable):
    var key: UInt32
    var cell: Block


struct _Registry(Movable):
    var entries: List[_Entry]

    def __init__(out self):
        self.entries = {}

    def reserve[T: Defaultable & Movable & Deinitable](mut self, key: UInt32) -> Pointer[T, MutUntrackedOrigin]:
        for i in range(len(self.entries)):
            if self.entries[i].key == key:
                # The caller guarantees a single closed type per key and scope.
                return self.entries[i].cell.at.unsafe_bitcast[T]()
        var storage = Block(T())
        var result = storage.at.unsafe_bitcast[T]()
        self.entries.append(_Entry(key, storage^))
        return result


struct _Shared[H: Movable, T: Movable](Movable, Defaultable):
    var gate: _LockState
    var id: Optional[Allocation[Self.H, Self.T]]

    def __init__(out self):
        self.gate = _LockState()
        self.id = None


struct _SharedSlots(Movable):
    var lock: _LockState
    var slots: _Registry

    def __init__(out self):
        self.lock = _LockState()
        self.slots = _Registry()


@no_inline
def _process() -> Pointer[_SharedSlots, MutUntrackedOrigin]:
    # Mojo destroys _Global before process exit. A detached worker may even
    # make its first lookup then. Keep one permanent, explicitly zeroed word.
    comptime Root = Pointer[UInt64, MutUntrackedOrigin]
    var cell = __mlir_op.`pop.global_alloc`[
        name=_get_kgen_string["tsonic.platform.process.table"](),
        count=Int(1).__mlir_index__(),
        _type=Root._mlir_kgen_pointer_type,
        alignment=align_of[UInt64]().__mlir_index__(),
        initializer=__mlir_attr.`0 : i64`,
    ]()
    var root = Root(kgen_pointer=cell)
    var address = Atomic[UInt64].load[ordering=Ordering.acquire](root)
    if address == 0:
        var table = unsafe_alloc[_SharedSlots](1)
        table.unsafe_write(_SharedSlots())
        if Atomic[UInt64].compare_exchange[
            success_ordering=Ordering.acquire_release, failure_ordering=Ordering.acquire
        ](root, address, UInt64(Int(table))):
            return table.unsafe_origin_cast[MutUntrackedOrigin]()
        # Only the winner is reachable. The failed exchange supplied its address.
        table.unsafe_deinit_pointee()
        table.unsafe_free()
    return Pointer[_SharedSlots, MutUntrackedOrigin](unsafe_from_address=Int(address))


struct ProcessReservation[H: Movable, T: Movable](Movable):
    comptime Id = Allocation[Self.H, Self.T]
    comptime Cell = Pointer[_Shared[Self.H, Self.T], MutUntrackedOrigin]
    var _cell: Self.Cell
    var _held: Bool

    def __init__(out self, cell: Self.Cell) raises Failure:
        if not cell[].gate.enter():
            raise Failure("Recursive process slot initialization", "")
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
        if not self._held:
            abort("Cannot publish an occupied process slot")
        self._cell[].id = id
        self._cell[].gate.leave()


def reserve_process[S: AnyType, //, H: Movable, T: Movable](
    scope: S, key: UInt32
) raises Failure -> ProcessReservation[H, T]:
    var table = _process()
    if not table[].lock.enter():
        raise Failure("Recursive process registry access", "")
    var slot = table[].slots.reserve[_Shared[H, T]](key)
    table[].lock.leave()
    return ProcessReservation[H, T](slot)


struct _State(Movable):
    var slots: _Registry
    var ends: List[_End]
    var closed: Bool

    def __init__(out self):
        self.slots = _Registry()
        self.ends = {}
        self.closed = False


trait Entry(Deinitable, Movable):
    def invoke(deinit self, executor: Executor) raises Failure:
        ...


struct Executor(Movable):
    var state: ArcPointer[_State]

    def __init__(out self):
        self.state = ArcPointer(_State())

    def __init__(out self, var state: ArcPointer[_State]):
        self.state = state^

    def retained(self) -> Self:
        # Only an escaping edge that needs this executor takes a count.
        return Self(self.state.copy())

    def enter[F: Entry, //](self, var body: F) raises Failure:
        body^.invoke(self)

    def close(mut self) raises Failure:
        # Only the driver closes, on the executor thread. Mark closed before
        # running ends, which may themselves attempt to reserve a slot.
        if self.state[].closed:
            return
        self.state[].closed = True
        var pending: Optional[Failure] = None
        while len(self.state[].ends):
            var end = self.state[].ends.pop()
            try:
                end.run(end.at, self)
            except error:
                pending = error^
        if pending:
            raise pending.take()


def end_thread() raises Failure:
    var failure = retirethread()
    if failure:
        raise failure.take()


struct Reservation[H: Movable, T: Movable](Movable):
    comptime Cell = Pointer[_Cell[Self.H, Self.T], MutUntrackedOrigin]
    var _slot: Self.Cell
    var _executor: Optional[Pointer[_State, MutUntrackedOrigin]]
    var _key: UInt32

    def __init__(out self, slot: Self.Cell, executor: Optional[Pointer[_State, MutUntrackedOrigin]], key: UInt32) raises Failure:
        if slot[].busy:
            if not executor:
                raise Failure("Recursive thread slot initialization", "")
            raise Failure("Recursive executor slot initialization", "")
        self._slot = slot
        self._executor = executor
        self._key = key
        slot[].busy = not slot[].id

    def __deinit__(deinit self):
        # An uncommitted initializer leaves the local slot vacant.
        self._slot[].busy = False

    def current(self) -> Optional[Allocation[Self.H, Self.T]]:
        return self._slot[].id.copy()

    def publish[J: Entry, //](
        deinit self, id: Allocation[Self.H, Self.T], var retire: J
    ):
        if not self._slot[].busy or self._slot[].id:
            abort("Cannot publish an occupied local slot")
        var end = _End(retire^)
        if self._executor:
            self._executor.value()[].ends.append(end^)
        else:
            self._slot[].on_exit = end^
            publishthread(Int(self._key))
        self._slot[].id = id
        self._slot[].busy = False


def reserve_thread[S: AnyType, //, H: Movable, T: Movable](
    scope: S, key: UInt32
) raises Failure -> Reservation[H, T]:
    var slot = threadstate[_Cell[H, T]](Int(key), "", _end_cell[H, T])
    return Reservation[H, T](slot, None, key)


def reserve_executor[S: AnyType, //, H: Movable, T: Movable](
    scope: S, key: UInt32, executor: Executor
) raises Failure -> Reservation[H, T]:
    # The caller lends the executor until publication or abandonment of
    # this reservation. A reservation never keeps a count of its own.
    if executor.state[].closed:
        raise Failure("The executor has closed", "")
    var slot = executor.state[].slots.reserve[_Cell[H, T]](key)
    # Leave room for every nested, still uncommitted initializer.
    executor.state[].ends.reserve(len(executor.state[].slots.entries))
    return Reservation[H, T](slot, Pointer(to=executor.state[]).unsafe_origin_cast[MutUntrackedOrigin](), key)
