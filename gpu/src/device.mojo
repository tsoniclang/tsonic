from max.gpu import WARP_SIZE, block_idx, global_idx, thread_idx
from .shape import Grid, NativeGrid, Triple
from std.sys.info import size_of
from .memory import Note, View, Room
from .atomics import update
from max.gpu import barrier as synchronize, external_memory
from std.atomic import fence as device_fence
from std.sys.intrinsics import likely
from std.memory import MaybeUninit, unsafe_stack_allocation
from .cooperate import voters, selected, wave_value, group_lane, group_value
from tsonic_runtime.number import numeric_type
from std.bit import count_trailing_zeros
from max.gpu.primitives.warp import shuffle_idx


trait Combine:
    comptime T: TrivialRegisterPassable
    def call(self, a: Self.T, b: Self.T) -> Self.T:
        ...


@fieldwise_init
struct Wave(ImplicitlyCopyable, TrivialRegisterPassable):
    var lane: UInt32
    var size: UInt32
    var index: UInt32
    var _note: Note

    @inline(.always)
    def sum[T: TrivialRegisterPassable, //](self, value: T) -> T:
        return rebind[T](wave_value["sum"](rebind[Scalar[numeric_type[T]()]](value), self.lane))

    @inline(.always)
    def min[T: TrivialRegisterPassable, //](self, value: T) -> T:
        return rebind[T](wave_value["min"](rebind[Scalar[numeric_type[T]()]](value), self.lane))

    @inline(.always)
    def max[T: TrivialRegisterPassable, //](self, value: T) -> T:
        return rebind[T](wave_value["max"](rebind[Scalar[numeric_type[T]()]](value), self.lane))

    @inline(.always)
    def scan[T: TrivialRegisterPassable, //](self, value: T) -> T:
        return rebind[T](wave_value["scan"](rebind[Scalar[numeric_type[T]()]](value), self.lane))

    @inline(.always)
    def `and`[T: TrivialRegisterPassable, //](self, value: T) -> T:
        return rebind[T](wave_value["and"](rebind[Scalar[numeric_type[T]()]](value), self.lane))

    @inline(.always)
    def `or`[T: TrivialRegisterPassable, //](self, value: T) -> T:
        return rebind[T](wave_value["or"](rebind[Scalar[numeric_type[T]()]](value), self.lane))

    @inline(.always)
    def any(self, test: Bool) -> Bool:
        return voters(test) != 0

    @inline(.always)
    def all(self, test: Bool) -> Bool:
        return voters(not test) == 0

    @inline(.always)
    def votes(self, test: Bool) -> UInt64:
        return voters(test)

    @inline(.always)
    def `from`[T: TrivialRegisterPassable, //](self, value: T, lane: UInt32, place: UInt32) -> T:
        var source = lane
        return rebind[T](selected(rebind[Scalar[numeric_type[T]()]](value), source, self.lane, self._note, place))

    @inline(.always)
    def up[T: TrivialRegisterPassable, //](self, value: T, n: UInt32, place: UInt32) -> T:
        var source = self.lane - n
        return rebind[T](selected(rebind[Scalar[numeric_type[T]()]](value), source, self.lane, self._note, place))

    @inline(.always)
    def down[T: TrivialRegisterPassable, //](self, value: T, n: UInt32, place: UInt32) -> T:
        var source = self.lane + n if n < self.size else self.size
        return rebind[T](selected(rebind[Scalar[numeric_type[T]()]](value), source, self.lane, self._note, place))

    @inline(.always)
    def swap[T: TrivialRegisterPassable, //](self, value: T, mask: UInt32, place: UInt32) -> T:
        var source = self.lane ^ mask
        return rebind[T](selected(rebind[Scalar[numeric_type[T]()]](value), source, self.lane, self._note, place))

    @inline(.always)
    def first[T: TrivialRegisterPassable, //](self, value: T) -> T:
        var mask = voters(True)
        return rebind[T](shuffle_idx(UInt(mask), rebind[Scalar[numeric_type[T]()]](value), UInt32(count_trailing_zeros(mask))))

    @inline(.always)
    def join[T: TrivialRegisterPassable, F: Combine, //](self, value: T, combine: F) -> T:
        var mask = voters(True)
        var left = mask
        var result = value
        while left != 0:
            var index = UInt32(count_trailing_zeros(left))
            var next = rebind[T](shuffle_idx(UInt(mask), rebind[Scalar[numeric_type[T]()]](value), index))
            result = next if left == mask else rebind[T](combine.call(rebind[F.T](result), rebind[F.T](next)))
            left &= left - 1
        return result


@inline(.always)
def _linear(position: Triple, shape: Triple) -> UInt32:
    return position.x + shape.x * (position.y + shape.y * position.z)


struct At(ImplicitlyCopyable, TrivialRegisterPassable):
    var index: UInt32
    var `global`: Triple
    var group: Triple
    var thread: Triple
    var grid: Grid
    var wave: Wave
    var note: Note
    var _extent: Triple

    def __init__(out self, grid: NativeGrid, note: Note):
        self.note = note
        self.grid = Grid(grid.groups, grid.threads)
        self._extent = grid.extent
        self.thread = Triple(UInt32(thread_idx.x), UInt32(thread_idx.y), UInt32(thread_idx.z))
        self.group = Triple(UInt32(block_idx.x), UInt32(block_idx.y), UInt32(block_idx.z))
        self.`global` = Triple(UInt32(global_idx.x), UInt32(global_idx.y), UInt32(global_idx.z))
        self.index = _linear(self.`global`, grid.extent)
        var local = _linear(self.thread, grid.threads)
        var size = UInt32(WARP_SIZE)
        self.wave = Wave(local % size, size, local // size, note)

    def active(self) -> Bool:
        return (
            self.`global`.x < self._extent.x
            and self.`global`.y < self._extent.y
            and self.`global`.z < self._extent.z
        )


    def read[T: Movable & Deinitable, //](self, buffer: View[T]) -> Span[T, ImmUnsafeAnyOrigin]:
        return Span[T, ImmUnsafeAnyOrigin](
            unsafe_ptr=buffer.data().unsafe_mut_cast[False](), length=Int(buffer.count)
        )

    @inline(.always)
    def set[T: Movable & Deinitable, //](self, buffer: View[T], value: T, place: UInt32):
        if self.index < buffer.count:
            _write(buffer.data().unsafe_offset(Int(self.index)), value)
        else:
            self.note.record(1, place)

    def cells[T: Movable & Deinitable, //](self, buffer: View[T]) -> Cells[T]:
        return Cells[T](buffer.data(), None, buffer.count, self.note)

    @inline(.always)
    def shared[T: Movable & Deinitable, count: Int, site: Int](self) -> Cells[T]:
        comptime name = String(t"tsonic_shared_{site}")
        var address = unsafe_stack_allocation[
            count, T, name=StaticString(name), address_space=.shared
        ]()
        return Cells[T](None, address, UInt32(count), self.note)

    @inline(.always)
    def shared[T: Movable & Deinitable, //](self, room: Room[T]) -> Cells[T]:
        var base = external_memory[UInt8, address_space=.shared, alignment=16]()
        var data = base.unsafe_offset(Int(room.offset)).unsafe_bitcast[T]()
        return Cells[T](None, data, room.count, self.note)

    def _threads(self) -> UInt32:
        var dims = self.grid.threads
        return dims.x * dims.y * dims.z

    @inline(.always)
    def sum[T: TrivialRegisterPassable, //](self, value: T) -> T:
        var index = _linear(self.thread, self.grid.threads)
        return rebind[T](group_value["sum"](rebind[Scalar[numeric_type[T]()]](value), index, self._threads()))

    @inline(.always)
    def min[T: TrivialRegisterPassable, //](self, value: T) -> T:
        var index = _linear(self.thread, self.grid.threads)
        return rebind[T](group_value["min"](rebind[Scalar[numeric_type[T]()]](value), index, self._threads()))

    @inline(.always)
    def max[T: TrivialRegisterPassable, //](self, value: T) -> T:
        var index = _linear(self.thread, self.grid.threads)
        return rebind[T](group_value["max"](rebind[Scalar[numeric_type[T]()]](value), index, self._threads()))

    @inline(.always)
    def scan[T: TrivialRegisterPassable, //](self, value: T) -> T:
        var index = _linear(self.thread, self.grid.threads)
        return rebind[T](group_value["scan"](rebind[Scalar[numeric_type[T]()]](value), index, self._threads()))

    @inline(.always)
    def `from`[T: TrivialRegisterPassable, //](self, value: T, thread: UInt32, place: UInt32) -> T:
        var index = _linear(self.thread, self.grid.threads)
        if thread >= self._threads():
            self.note.record(4, place)
        return rebind[T](group_lane(rebind[Scalar[numeric_type[T]()]](value), index, thread, self._threads()))

    def barrier(self):
        synchronize()

    def fence(self):
        device_fence[.sequential]()


@fieldwise_init
struct Cells[T: Movable & Deinitable](ImplicitlyCopyable):
    var _buffer: Optional[Pointer[Self.T, MutUntrackedOrigin]]
    var _tile: Optional[Pointer[Self.T, MutUntrackedOrigin, address_space=.shared]]
    var _count: UInt32
    var _note: Note

    @inline(.always)
    def _valid(self, index: UInt32, place: UInt32) -> Bool:
        if likely(index < self._count):
            return True
        self._note.record(1, place)
        return False

    @inline(.always)
    def loadAt(self, index: UInt32) -> Self.T:
        if self._buffer:
            return _read(self._buffer.unsafe_value().unsafe_offset(Int(index)))
        return _read(self._tile.unsafe_value().unsafe_offset(Int(index)))

    @inline(.always)
    def storeAt(self, index: UInt32, value: Self.T):
        if self._buffer:
            _write(self._buffer.unsafe_value().unsafe_offset(Int(index)), value)
        else:
            _write(self._tile.unsafe_value().unsafe_offset(Int(index)), value)

    @inline(.always)
    def load(self, index: UInt32, place: UInt32) -> Self.T:
        if likely(index < self._count):
            return self.loadAt(index)
        self._note.record(1, place)
        return _empty[Self.T]()

    @inline(.always)
    def store(self, index: UInt32, value: Self.T, place: UInt32):
        if likely(index < self._count):
            self.storeAt(index, value)
        else:
            self._note.record(1, place)

    @inline(.always)
    def _apply[op: StaticString](
        self, index: UInt32, value: Self.T, test: Self.T, place: UInt32
    ) -> Self.T:
        if not self._valid(index, place):
            return _empty[Self.T]()
        if self._buffer:
            return update[op](self._buffer.unsafe_value().unsafe_offset(Int(index)), value, test)
        return update[op](self._tile.unsafe_value().unsafe_offset(Int(index)), value, test)

    def add(self, index: UInt32, value: Self.T, place: UInt32) -> Self.T:
        return self._apply["add"](index, value, value, place)

    def subtract(self, index: UInt32, value: Self.T, place: UInt32) -> Self.T:
        return self._apply["subtract"](index, value, value, place)

    def min(self, index: UInt32, value: Self.T, place: UInt32) -> Self.T:
        return self._apply["min"](index, value, value, place)

    def max(self, index: UInt32, value: Self.T, place: UInt32) -> Self.T:
        return self._apply["max"](index, value, value, place)

    def `and`(self, index: UInt32, value: Self.T, place: UInt32) -> Self.T:
        return self._apply["and"](index, value, value, place)

    def `or`(self, index: UInt32, value: Self.T, place: UInt32) -> Self.T:
        return self._apply["or"](index, value, value, place)

    def xor(self, index: UInt32, value: Self.T, place: UInt32) -> Self.T:
        return self._apply["xor"](index, value, value, place)

    def exchange(self, index: UInt32, value: Self.T, place: UInt32) -> Self.T:
        return self._apply["exchange"](index, value, value, place)

    def compareExchange(
        self, index: UInt32, expected: Self.T, desired: Self.T, place: UInt32
    ) -> Self.T:
        return self._apply["compareExchange"](index, desired, expected, place)


@inline(.always)
def _write[T: Movable & Deinitable, //](address: MutPointer[T, _, address_space=_], value: T):
    comptime if conforms_to(T, TrivialRegisterPassable):
        address[] = value
    else:
        var dst = address.unsafe_bitcast[UInt8]()
        var src = Pointer(to=value).unsafe_bitcast[UInt8]()
        comptime for i in range(size_of[T]()):
            dst[unsafe_offset=i] = src[unsafe_offset=i]


@inline(.always)
def _read[T: Movable & Deinitable, //](address: MutPointer[T, _, address_space=_]) -> T:
    comptime if conforms_to(T, TrivialRegisterPassable):
        return address[]
    else:
        var tmp = MaybeUninit[T]()
        var src = address.unsafe_bitcast[UInt8]()
        var dst = tmp.unsafe_ptr().unsafe_bitcast[UInt8]()
        comptime for i in range(size_of[T]()):
            dst[unsafe_offset=i] = src[unsafe_offset=i]
        return tmp^.unsafe_assume_init()


@inline(.always)
def _empty[T: Movable & Deinitable]() -> T:
    comptime if not conforms_to(T, TrivialRegisterPassable):
        return MaybeUninit[T].zeroed().unsafe_assume_init()
    var cell = MaybeUninit[T]()
    var bytes = cell.unsafe_ptr().unsafe_bitcast[UInt8]()
    comptime for i in range(size_of[T]()):
        bytes[unsafe_offset=i] = UInt8(0)
    return cell^.unsafe_assume_init()
