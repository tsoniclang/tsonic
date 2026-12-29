# LLD 13. Queue and device operations on the same storage. Common owns routing and completion.
from max.gpu import WARP_SIZE, block_idx, global_idx, thread_idx, barrier as synchronize, external_memory
from max.gpu.host import DeviceContext, DeviceBuffer, HostBuffer, DeviceEvent
from max.gpu.host.device_attribute import DeviceAttribute
from max.gpu.host.device_graph import DeviceGraph
from max.gpu.primitives.warp import shuffle_idx, vote
from std.atomic import Atomic, fence as device_fence
from std.bit import count_leading_zeros, count_trailing_zeros
from std.memory import ArcPointer, bitcast, MaybeUninit, unsafe_stack_allocation
from std.sys import align_of, size_of, has_accelerator, is_nvidia_gpu, llvm_intrinsic
from std.sys.intrinsics import likely
from tsonic_runtime.number import numeric_type


@fieldwise_init
struct Note(ImplicitlyCopyable, TrivialRegisterPassable):
    var data: Pointer[UInt32, MutUntrackedOrigin]

    def record(self, code: UInt32, place: UInt32):
        var seen = UInt32(0)
        comptime if is_nvidia_gpu():
            if Atomic[UInt32].compare_exchange[success_ordering=.relaxed, failure_ordering=.relaxed](
                self.data, seen, code
            ):
                self.data[unsafe_offset=1] = place
            return
        while not Atomic[UInt32].compare_exchange[
            success_ordering=.relaxed, failure_ordering=.relaxed, weak=True
        ](self.data, seen, code):
            if seen != 0:
                return
        self.data[unsafe_offset=1] = place

struct View[T: Movable & Deinitable](ImplicitlyCopyable, TrivialRegisterPassable):
    var address: Pointer[Self.T, MutUntrackedOrigin, address_space=.global]
    var count: UInt32

    def __init__(out self, data: Pointer[Self.T, MutUntrackedOrigin], count: UInt32):
        self.address = data.unsafe_address_space_cast[.global]()
        self.count = count

    def data(self) -> Pointer[Self.T, MutUntrackedOrigin]:
        return self.address.unsafe_address_space_cast[.generic]()


@fieldwise_init
struct Room[T: Movable & Deinitable](ImplicitlyCopyable, TrivialRegisterPassable):
    var offset: UInt32
    var count: UInt32


struct Retained(Movable):
    var owners: List[DeviceContext[]]
    var buffers: List[DeviceBuffer[DType.uint8]]

    def __init__(out self):
        self.owners = []
        self.buffers = []


@fieldwise_init
struct Recording(Movable):
    var graph: DeviceGraph
    var retained: Retained


struct Issued(Movable):
    var pins: List[HostBuffer[DType.uint8]]
    var stamps: List[HostBuffer[DType.uint64]]
    var clocks: List[DeviceBuffer[DType.uint64]]
    var replays: List[ArcPointer[Recording]]

    def __init__(out self):
        self.pins = []
        self.stamps = []
        self.clocks = []
        self.replays = []

    def __bool__(self) -> Bool:
        return Bool(len(self.pins) or len(self.stamps) or len(self.replays))


@fieldwise_init
struct Snapshot(Movable):
    var number: UInt64
    var slot: Optional[HostBuffer[DType.uint32]]
    var owners: Issued


struct _Limits(Movable):
    var device: UInt32
    var api: String
    var architecture: String
    var major: UInt32
    var groupsX: UInt32
    var groupsY: UInt32
    var groupsZ: UInt32
    var threadsX: UInt32
    var threadsY: UInt32
    var threadsZ: UInt32
    var threadsPerGroup: UInt32
    var sharedBytes: UInt32
    var memoryBytes: UInt64

    def __init__(out self, ctx: DeviceContext[]) raises:
        var device = ctx.device()
        self.device = UInt32(device.id)
        self.api = String(ctx.api())
        self.architecture = String(device.get_arch()) if self.api == "hip" else String()
        self.major = 0
        if self.api == "cuda":
            self.major = UInt32(device.get_attribute(DeviceAttribute.COMPUTE_CAPABILITY_MAJOR))
        self.groupsX = UInt32(device.max_grid_dim_x())
        self.groupsY = UInt32(device.max_grid_dim_y())
        self.groupsZ = UInt32(device.max_grid_dim_z())
        self.threadsX = UInt32(device.get_attribute(DeviceAttribute.MAX_BLOCK_DIM_X))
        self.threadsY = UInt32(device.get_attribute(DeviceAttribute.MAX_BLOCK_DIM_Y))
        self.threadsZ = UInt32(device.get_attribute(DeviceAttribute.MAX_BLOCK_DIM_Z))
        self.threadsPerGroup = UInt32(device.max_threads_per_block())
        self.sharedBytes = UInt32(device.max_shared_memory_per_block())
        self.memoryBytes = UInt64(ctx.get_memory_info()[1])


struct Stream(Movable):
    var ctx: DeviceContext[]
    var slot: DeviceBuffer[DType.uint32]
    var places: Dict[UInt32, String]
    var pending: List[Snapshot]
    var issued: Issued
    var number: UInt64
    var limits: _Limits
    var dirty: Bool
    var recording: Optional[DeviceContext[]]
    var retained: Retained

    def __init__(out self, ctx: DeviceContext[]) raises:
        self.limits = _Limits(ctx)
        self.ctx = ctx
        self.slot = ctx.enqueue_create_buffer[.uint32](2)
        ctx.enqueue_memset(self.slot, 0)
        self.places = {}
        self.pending = []
        self.issued = Issued()
        self.number = 0
        self.dirty = False
        self.recording = None
        self.retained = Retained()

    def __deinit__(deinit self):
        # No claim accepted these buffers. Drain the queue before freeing them.
        if self.issued or len(self.pending):
            try:
                self.ctx.synchronize()
            except:
                pass

    def checkpoint(mut self) raises -> DeviceEvent:
        if self.recording:
            raise Error("A GPU recording cannot contain a host wait or mark")
        if self.dirty or self.issued:
            var slot: Optional[HostBuffer[DType.uint32]] = None
            if self.dirty:
                slot = self.ctx.enqueue_create_host_buffer[.uint32](2)
                try:
                    self.ctx.enqueue_copy(slot.value(), self.slot)
                    self.ctx.enqueue_memset(self.slot, 0)
                except failure:
                    # A copy may already target slot. Keep it alive through the drain.
                    try:
                        self.ctx.synchronize()
                    except:
                        pass
                    raise failure^
                self.dirty = False
            var owners = Issued()
            swap(owners, self.issued)
            self.number += 1
            self.pending.append(Snapshot(self.number, slot, owners^))
        var event = self.ctx.create_event()
        self.ctx.stream().record_event(event)
        return event

    def collect(mut self, number: UInt64) -> List[Snapshot]:
        var taken: List[Snapshot] = []
        if self.number <= number:
            swap(taken, self.pending)
        elif len(self.pending) and self.pending[0].number <= number:
            var all_entries: List[Snapshot] = []
            swap(all_entries, self.pending)
            for entry in all_entries^:
                if entry.number <= number:
                    taken.append(entry^)
                else:
                    self.pending.append(entry^)
        return taken^


struct NativeQueue(ImplicitlyCopyable, Identifiable):
    var state: ArcPointer[Stream]

    def __init__(out self, ctx: DeviceContext[]) raises:
        self.state = ArcPointer(Stream(ctx))

    def __is__(self, other: Self) -> Bool:
        return self.state is other.state

    def target(self) -> DeviceContext[]:
        if self.state[].recording:
            return self.state[].recording.value()
        return self.ctx()

    def hold(self, storage: DeviceBuffer[DType.uint8]):
        if self.state[].recording:
            self.state[].retained.buffers.append(storage)

    def order(self, home: Self):
        if self.state[].recording and not (self is home):
            self.state[].retained.owners.append(home.ctx())

    def copy_in(self, outbuf: DeviceBuffer[DType.uint8], data: HostBuffer[DType.uint8]) raises:
        self.state[].issued.pins.append(data)
        if not self.state[].recording:
            self.ctx().enqueue_copy(outbuf, data)
            return
        var frozen = self.ctx().enqueue_create_buffer[.uint8](len(data))
        self.ctx().enqueue_copy(frozen, data)
        self.blit(outbuf, frozen)

    def blit(self, outbuf: DeviceBuffer[DType.uint8], source: DeviceBuffer[DType.uint8]) raises:
        if not self.state[].recording:
            self.ctx().enqueue_copy(outbuf, source)
            return
        self.hold(outbuf)
        self.hold(source)
        var target = outbuf
        var dst = target.unsafe_ptr().unsafe_origin_cast[MutUntrackedOrigin]()
        var src = source.unsafe_ptr().unsafe_origin_cast[ImmUntrackedOrigin]()
        var bytes = UInt64(len(outbuf))
        var stride = UInt64(len(source))
        var groups = min(65535, (len(outbuf) + 255) // 256)
        var step = UInt64(groups * 256)
        def copy_bytes() {var}:
            var i = UInt64(global_idx.x)
            while i < bytes:
                dst[unsafe_offset=Int(i)] = src[unsafe_offset=Int(i % stride)]
                i += step
        self.target().enqueue_closure(copy_bytes, grid_dim=groups, block_dim=256)

    def note(self) -> Note:
        if not self.state[].recording:
            self.state[].dirty = True
        return Note(self.state[].slot.unsafe_ptr().unsafe_origin_cast[MutUntrackedOrigin]())

    def ctx(self) -> DeviceContext[]:
        return self.state[].ctx


@fieldwise_init
struct _Storage(Movable):
    var home: NativeQueue
    var storage: DeviceBuffer[DType.uint8]
    var users: List[DeviceContext[]]

    def remember(mut self, queue: NativeQueue):
        if self.home is queue:
            return
        var ctx = queue.ctx()
        for previous in self.users:
            if previous == ctx:
                return
        self.users.append(ctx)

    def __deinit__(deinit self):
        for other in self.users:
            try:
                self.home.ctx().enqueue_wait_for(other)
            except:
                try:
                    other.synchronize()
                except:
                    # A synchronization error reports a failed stream.
                    pass


def size[T: Movable & Deinitable](count: UInt32) raises -> Int:
    comptime if size_of[T]() == 0:
        return 0
    else:
        if Int(count) > Int.max // size_of[T]():
            raise Error("GPU allocation exceeds the address space")
        return Int(count) * size_of[T]()


@fieldwise_init
struct NativeBuffer[T: Movable & Deinitable](ImplicitlyCopyable, Identifiable):
    comptime DeviceType = View[Self.T]
    var allocation: ArcPointer[_Storage]
    var start: UInt32
    var count: UInt32

    def __is__(self, other: Self) -> Bool:
        return self.allocation is other.allocation and self.start == other.start and self.count == other.count

    def view(self) -> View[Self.T]:
        # The allocation always has storage. An empty part never offsets into it.
        var base = self.allocation[].storage.unsafe_ptr().unsafe_origin_cast[MutUntrackedOrigin]()
        var address = base.unsafe_bitcast[Self.T]()
        if self.count:
            address = address.unsafe_offset(Int(self.start))
        return View[Self.T](address, self.count)

    def bytes(self) raises -> DeviceBuffer[DType.uint8]:
        return self.allocation[].storage.create_sub_buffer[.uint8](
            size[Self.T](self.start), size[Self.T](self.count)
        )


@fieldwise_init
struct NativeRoom[T: Movable & Deinitable](ImplicitlyCopyable, TrivialRegisterPassable):
    comptime DeviceType = Room[Self.T]
    var count: UInt32


def allocate[T: Movable & Deinitable](queue: NativeQueue, count: UInt32) raises -> NativeBuffer[T]:
    var storage = queue.ctx().enqueue_create_buffer[.uint8](max(1, size[T](count)))
    return NativeBuffer[T](ArcPointer(_Storage(queue, storage, [])), 0, count)


def subview[T: Movable & Deinitable, //](value: NativeBuffer[T], start: UInt32, count: UInt32) raises -> NativeBuffer[T]:
    if start > value.count or count > value.count - start:
        raise Error("GPU part exceeds the buffer")
    return NativeBuffer[T](value.allocation, value.start + start, count)


def capacity[T: Movable & Deinitable, //](buffer: NativeBuffer[T], bytes: UInt32) -> UInt32:
    comptime if align_of[T]() > 16 or size_of[T]() == 0:
        return 0
    else:
        return UInt32(Int(bytes) // size_of[T]())


def room[T: Movable & Deinitable](count: UInt32) -> NativeRoom[T]:
    return NativeRoom[T](count)



def deviceCount() raises -> UInt32:
    if not has_accelerator():
        return 0
    return UInt32(DeviceContext.number_of_devices())


def openQueue(index: UInt32) raises -> NativeQueue:
    return NativeQueue(DeviceContext(Int(index)))


def canReach(queue: NativeQueue, peer: UInt32) raises -> Bool:
    var other = DeviceContext(Int(peer))
    return queue.ctx().device().can_access_peer(other.device())


@fieldwise_init
struct Allocation(ImplicitlyCopyable, Identifiable):
    var storage: ArcPointer[_Storage]

    def __is__(self, other: Self) -> Bool:
        return self.storage is other.storage


def zero[T: Movable & Deinitable, //](buffer: NativeBuffer[T]) raises:
    if size[T](buffer.count):
        var queue = buffer.allocation[].home
        queue.hold(buffer.allocation[].storage)
        queue.target().enqueue_memset(buffer.bytes(), 0)


def limitDevice(queue: NativeQueue) -> UInt32:
    return queue.state[].limits.device


def limitApi(queue: NativeQueue) -> String:
    return queue.state[].limits.api.copy()


def limitArchitecture(queue: NativeQueue) -> String:
    return queue.state[].limits.architecture.copy()


def limitMajor(queue: NativeQueue) -> UInt32:
    return queue.state[].limits.major


def limitGroupsX(queue: NativeQueue) -> UInt32:
    return queue.state[].limits.groupsX


def limitGroupsY(queue: NativeQueue) -> UInt32:
    return queue.state[].limits.groupsY


def limitGroupsZ(queue: NativeQueue) -> UInt32:
    return queue.state[].limits.groupsZ


def limitThreadsX(queue: NativeQueue) -> UInt32:
    return queue.state[].limits.threadsX


def limitThreadsY(queue: NativeQueue) -> UInt32:
    return queue.state[].limits.threadsY


def limitThreadsZ(queue: NativeQueue) -> UInt32:
    return queue.state[].limits.threadsZ


def limitThreadsPerGroup(queue: NativeQueue) -> UInt32:
    return queue.state[].limits.threadsPerGroup


def limitSharedBytes(queue: NativeQueue) -> UInt32:
    return queue.state[].limits.sharedBytes


def limitMemoryBytes(queue: NativeQueue) -> UInt64:
    return queue.state[].limits.memoryBytes


def viewHome[T: Movable & Deinitable, //](buffer: NativeBuffer[T]) -> NativeQueue:
    return buffer.allocation[].home


def viewAllocation[T: Movable & Deinitable, //](buffer: NativeBuffer[T]) -> Allocation:
    return Allocation(buffer.allocation)


def viewStart[T: Movable & Deinitable, //](buffer: NativeBuffer[T]) -> UInt32:
    return buffer.start


def viewCount[T: Movable & Deinitable, //](buffer: NativeBuffer[T]) -> UInt32:
    return buffer.count


@inline(.always)
def _change[
    dtype: DType, //, op: StaticString
](
    address: MutPointer[Scalar[dtype], _, address_space=_],
    value: Scalar[dtype],
    test: Scalar[dtype],
) -> Scalar[dtype]:
    comptime assert dtype in (
        DType.int32, DType.uint32, DType.int64, DType.uint64, DType.float32
    ), "Atomic cells require a 32- or 64-bit integer or float32"
    comptime A = Atomic[Scalar[dtype]]
    comptime if op == "add":
        return A.fetch_add[ordering=.relaxed](address, value)
    elif op == "subtract":
        return A.fetch_add[ordering=.relaxed](address, Scalar[dtype](0) - value)
    else:
        var seen = test
        while True:
            var next = value
            comptime if op == "min":
                next = min(seen, value)
            elif op == "max":
                next = max(seen, value)
            elif op == "and":
                next = seen & value
            elif op == "or":
                next = seen | value
            elif op == "xor":
                next = seen ^ value
            elif op == "exchange" or op == "compareExchange":
                pass
            else:
                comptime assert False, "Unknown atomic operation"
            if A.compare_exchange[success_ordering=.relaxed, failure_ordering=.relaxed, weak=True](
                address, seen, next
            ):
                return seen
            comptime if op == "compareExchange":
                # Metal requires weak CAS. Retry spurious failures only.
                comptime if dtype == .float32:
                    if bitcast[.uint32](seen) != bitcast[.uint32](test):
                        return seen
                else:
                    if seen != test:
                        return seen


@inline(.always)
def update[T: Movable & Deinitable, //, op: StaticString](
    address: MutPointer[T, _, address_space=_], value: T, test: T
) -> T:
    comptime dtype = numeric_type[T]()
    comptime S = Scalar[dtype]
    comptime P = Pointer[S, address.origin, address_space=address.address_space]
    var result = _change[op](rebind[P](address), rebind[S](value), rebind[S](test))
    return Pointer(to=result).unsafe_bitcast[T]().unsafe_take_pointee()


@inline(.always)
def voters(test: Bool) -> UInt64:
    comptime if is_nvidia_gpu():
        var mask = llvm_intrinsic["llvm.nvvm.activemask", UInt32, has_side_effect=True]()
        return UInt64(llvm_intrinsic[
            "llvm.nvvm.vote.ballot.sync", UInt32, UInt32, Bool, has_side_effect=True
        ](mask, test))
    elif WARP_SIZE == 64:
        return vote[.uint64](test)
    else:
        return UInt64(vote[.uint32](test))


@inline(.always)
def selected[D: DType](
    value: Scalar[D], source: UInt32, lane: UInt32, note: Note, place: UInt32
) -> Scalar[D]:
    var mask = voters(True)
    var valid = source < UInt32(WARP_SIZE) and (mask & (UInt64(1) << UInt64(source))) != 0
    var result = shuffle_idx(UInt(mask), value, source if valid else lane)
    if not valid:
        note.record(4, place)
        return 0
    return result


@inline(.always)
def _combine[D: DType, //, op: StaticString](a: Scalar[D], b: Scalar[D]) -> Scalar[D]:
    comptime if op == "min":
        return min(a, b)
    elif op == "max":
        return max(a, b)
    elif op == "and":
        return a & b
    elif op == "or":
        return a | b
    else:
        return a + b


@inline(.always)
def _sparse[D: DType, //, op: StaticString](value: Scalar[D], lane: UInt32, mask: UInt64) -> Scalar[D]:
    var left = mask
    var result = Scalar[D](0)
    while left != 0:
        var source = UInt32(count_trailing_zeros(left))
        var next = shuffle_idx(UInt(mask), value, source)
        comptime if op == "scan":
            if source < lane:
                result += next
        else:
            result = next if left == mask else _combine[op](result, next)
        left &= left - 1
    return result


@inline(.always)
def wave_value[D: DType, //, op: StaticString](value: Scalar[D], lane: UInt32) -> Scalar[D]:
    var mask = voters(True)
    if mask & (mask + 1) != 0:
        return _sparse[op](value, lane, mask)
    var result = value
    comptime for n in range(5 if WARP_SIZE == 32 else 6):
        comptime distance = UInt32(1 << n)
        var source = lane - distance if lane >= distance else lane
        var previous = shuffle_idx(UInt(mask), result, source)
        if lane >= distance:
            result = _combine[op](previous, result)
    comptime if op == "scan":
        var exclusive = shuffle_idx(UInt(mask), result, lane - 1 if lane > 0 else lane)
        return exclusive if lane > 0 else Scalar[D](0)
    else:
        return shuffle_idx(UInt(mask), result, UInt32(63 - count_leading_zeros(mask)))


@inline(.always)
def group_value[D: DType, //, op: StaticString](value: Scalar[D], index: UInt32, count: UInt32) -> Scalar[D]:
    comptime width = UInt32(WARP_SIZE)
    var wave = index // width
    var lane = index % width
    var waves = (count + width - 1) // width
    var scratch = unsafe_stack_allocation[32, Scalar[D], address_space=.shared]()
    var prefix = Scalar[D](0)
    comptime if op == "scan":
        prefix = wave_value["scan"](value, lane)
        if lane == width - 1 or index == count - 1:
            scratch[unsafe_offset=Int(wave)] = prefix + value
    else:
        var total = wave_value[op](value, lane)
        if lane == 0:
            scratch[unsafe_offset=Int(wave)] = total
    synchronize()
    if index < waves:
        var subtotal = scratch[unsafe_offset=Int(index)]
        var result = wave_value[op](subtotal, lane)
        scratch[unsafe_offset=Int(index)] = result
    synchronize()
    var answer = scratch[unsafe_offset=Int(wave)]
    synchronize()
    comptime if op == "scan":
        return answer + prefix
    else:
        return answer


@inline(.always)
def group_lane[D: DType, //](
    value: Scalar[D], index: UInt32, source: UInt32, count: UInt32
) -> Scalar[D]:
    var scratch = unsafe_stack_allocation[1024, Scalar[D], address_space=.shared]()
    scratch[unsafe_offset=Int(index)] = value
    synchronize()
    var result = Scalar[D](0)
    if source < count:
        result = scratch[unsafe_offset=Int(source)]
    synchronize()
    return result


# The by-value coordinates passed to a kernel. Public shape rules belong to common.
@fieldwise_init
struct Triple(ImplicitlyCopyable, TrivialRegisterPassable):
    var x: UInt32
    var y: UInt32
    var z: UInt32


@fieldwise_init
struct Grid(ImplicitlyCopyable, TrivialRegisterPassable):
    var groups: Triple
    var threads: Triple


@fieldwise_init
struct NativeGrid(ImplicitlyCopyable, TrivialRegisterPassable):
    var groups: Triple
    var threads: Triple
    var extent: Triple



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
