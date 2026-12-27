from std.builtin.device_passable import DevicePassable
from std.memory import ArcPointer, unsafe_memcpy
from std.sys import align_of, size_of
from .shape import Grid, NativeGrid, Triple, explicit, automatic
from .memory import Allocation, NativeBuffer, NativeQueue, NativeRoom, Note, Room, View, size
from .device import At


@fieldwise_init
struct _Range(ImplicitlyCopyable):
    var allocation: ArcPointer[Allocation]
    var start: UInt32
    var finish: UInt32
    var mode: UInt8

    def conflicts(self, other: Self) -> Bool:
        return (
            self.allocation is other.allocation
            and self.start < other.finish
            and other.start < self.finish
            and ((self.mode == 1) != (other.mode == 1))
        )


# The launch closure requires register-passable values. Only flat device data enters here.
def _width(n: Int) -> Int:
    var result = 1
    while result < n:
        result *= 2
    return result


struct DeviceCapture[T: Copyable & Deinitable](ImplicitlyCopyable, TrivialRegisterPassable):
    var bits: SIMD[DType.uint64, _width((size_of[Self.T]() + 7) // 8)]

    def __init__(out self, value: Self.T):
        self.bits = 0
        unsafe_memcpy(dest=Pointer(to=self.bits).unsafe_bitcast[Self.T](), src=Pointer(to=value), count=1)

    @always_inline
    def value(self) -> Self.T:
        return Pointer(to=self.bits).unsafe_bitcast[Self.T]()[].copy()


struct Launch(Movable):
    var queue: NativeQueue
    var grid: NativeGrid
    var note: Note
    var _uses: List[_Range]
    var _shared: Int

    def __init__(out self, queue: NativeQueue, grid: NativeGrid) raises:
        grid.validate(queue.ctx())
        self.queue = queue
        self.grid = grid
        self.note = queue.note()
        self._uses = []
        self._shared = 0

    def has(self, feature: String) raises -> Bool:
        return self.queue.has(feature)

    def require(self, feature: String) raises:
        if not self.has(feature):
            raise Error(String("GPU feature is unavailable: ", feature))

    def place(self, id: UInt32, text: String) raises:
        self.queue.state[].places[id] = text

    def encode[T: Movable & Deinitable, //](mut self, value: NativeBuffer[T], mode: UInt8) raises -> View[T]:
        if mode == 0:
            return value.view()
        var allocation = value.allocation
        if self.queue.ctx().device().id != allocation[].home.ctx().device().id:
            raise Error("GPU capture belongs to a different device")
        if value.count != 0:
            var item = _Range(allocation, value.start, value.start + value.count, mode)
            for prior in self._uses:
                if prior.conflicts(item):
                    raise Error("Overlapping GPU read and write captures")
            self._uses.append(item)
            allocation[].remember(self.queue)
            self.queue.hold(allocation[].storage)
            self.queue.order(allocation[].home)
        return value.view()

    def encode[T: Movable & Deinitable, //](mut self, value: NativeRoom[T], mode: UInt8) raises -> Room[T]:
        if mode == 0:
            return Room[T](0, 0)
        comptime alignment = align_of[T]()
        comptime if alignment > 16:
            raise Error("GPU room alignment exceeds 16 bytes")
        var offset = (self._shared + alignment - 1) // alignment * alignment
        var amount = size[T](value.count)
        if amount > self.queue.ctx().device().max_shared_memory_per_block() - offset:
            raise Error("GPU group uses too much shared memory")
        self._shared = offset + amount
        return Room[T](UInt32(offset), value.count)

    def enqueue[F: (def() -> None) & RegisterPassable & ImplicitlyCopyable, //](self, kernel: F) raises where not conforms_to(F, DevicePassable):
        var ctx = self.queue.target()
        if not self.queue.state[].recording:
            self.queue.state[].dirty = True
        ctx.enqueue_closure(
            kernel, grid_dim=self.grid.groups.dim(), block_dim=self.grid.threads.dim(),
            shared_mem_bytes=self._shared
        )


trait Kernel(Movable):
    def submit(self, mut plan: Launch) raises:
        ...


def noted(at: At, code: UInt32, place: UInt32):
    at.note.record(code, place)


def run[F: Kernel, //](queue: NativeQueue, grid: Grid, kernel: F) raises:
    var plan = Launch(queue, explicit(grid))
    kernel.submit(plan)


def eachSpace[F: Kernel, //](queue: NativeQueue, width: UInt32, height: UInt32, depth: UInt32, kernel: F) raises:
    if width == 0 or height == 0 or depth == 0:
        return
    var plan = Launch(queue, automatic(Triple(width, height, depth), queue.ctx()))
    kernel.submit(plan)


def eachPlane[F: Kernel, //](queue: NativeQueue, width: UInt32, height: UInt32, kernel: F) raises:
    eachSpace(queue, width, height, 1, kernel)


def each[F: Kernel, //](queue: NativeQueue, count: UInt32, kernel: F) raises:
    eachSpace(queue, count, 1, 1, kernel)
