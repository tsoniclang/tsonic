from max.gpu import global_idx
from .shape import Triple
from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Pending, Work
from max.gpu.host import DeviceContext, DeviceBuffer, HostBuffer, DeviceEvent
from max.gpu.host.device_attribute import DeviceAttribute
from std.memory import ArcPointer, unsafe_memcpy
from std.sys import align_of, size_of, has_accelerator
from std.sys import is_nvidia_gpu
from std.atomic import Atomic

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
struct Snapshot(ImplicitlyCopyable):
    var number: UInt64
    var slot: HostBuffer[DType.uint32]


struct Stream(Movable):
    var ctx: DeviceContext[]
    var slot: DeviceBuffer[DType.uint32]
    var places: Dict[UInt32, String]
    var pending: List[Snapshot]
    var number: UInt64
    var dirty: Bool
    var recording: Optional[DeviceContext[]]
    var retained: Retained

    def __init__(out self, ctx: DeviceContext[]) raises:
        self.ctx = ctx
        self.slot = ctx.enqueue_create_buffer[.uint32](2)
        ctx.enqueue_memset(self.slot, 0)
        self.places = {}
        self.pending = []
        self.number = 0
        self.dirty = False
        self.recording = None
        self.retained = Retained()

    def checkpoint(mut self) raises -> DeviceEvent:
        if self.recording:
            raise Error("A GPU recording cannot contain a host wait or mark")
        if self.dirty:
            var host = self.ctx.enqueue_create_host_buffer[.uint32](2)
            self.ctx.enqueue_copy(host, self.slot)
            self.ctx.enqueue_memset(self.slot, 0)
            self.number += 1
            self.pending.append(Snapshot(self.number, host))
            self.dirty = False
        var event = self.ctx.create_event()
        self.ctx.stream().record_event(event)
        return event

    def collect(mut self, number: UInt64) -> List[Snapshot]:
        var taken: List[Snapshot] = []
        if self.number <= number:
            swap(taken, self.pending)
        elif len(self.pending) and self.pending[0].number <= number:
            var rest: List[Snapshot] = []
            for entry in self.pending:
                if entry.number <= number:
                    taken.append(entry)
                else:
                    rest.append(entry)
            self.pending = rest^
        return taken^


struct NativeQueue(ImplicitlyCopyable, Identifiable):
    var state: ArcPointer[Stream]

    def __init__(out self, ctx: DeviceContext[]) raises:
        self.state = ArcPointer(Stream(ctx))

    def __is__(self, other: Self) -> Bool:
        return self.state is other.state

    def has(self, name: String) raises -> Bool:
        var ctx = self.ctx()
        var api = ctx.api()
        var cuda = api == "cuda"
        var hip = api == "hip"
        var metal = api == "metal"
        if name == "native:nvidia":
            return cuda
        if name == "native:amd":
            return hip
        if name == "native:apple":
            return metal
        if name == "bfloat16":
            if cuda:
                return ctx.device().get_attribute(DeviceAttribute.COMPUTE_CAPABILITY_MAJOR) >= 8
            if not hip:
                return False
            var arch = ctx.device().get_arch()
            return arch == "gfx908" or arch == "gfx90a" or arch.startswith("gfx94") or arch.startswith("gfx95") or arch.startswith("gfx12")
        if name == "int64" or name == "float16" or name == "waves":
            return cuda or hip or metal
        if name == "float64" or name == "atomic64" or name == "atomicFloat" or name == "print":
            return cuda or hip
        if name == "timing":
            return cuda
        if name == "recording":
            return cuda or hip
        if name == "reach":
            for i in range(DeviceContext.number_of_devices()):
                if i != Int(ctx.device().id):
                    var peer = DeviceContext(i)
                    if ctx.device().can_access_peer(peer.device()):
                        return True
        return False

    def target(self) -> DeviceContext[]:
        if self.state[].recording:
            return self.state[].recording.unsafe_value()
        return self.ctx()

    def hold(self, storage: DeviceBuffer[DType.uint8]):
        if self.state[].recording:
            self.state[].retained.buffers.append(storage)

    def order(self, home: Self):
        if self.state[].recording and not (self is home):
            self.state[].retained.owners.append(home.ctx())

    def copy_in(self, outbuf: DeviceBuffer[DType.uint8], data: HostBuffer[DType.uint8]) raises:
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
        return Note(self.state[].slot.unsafe_ptr().unsafe_origin_cast[MutUntrackedOrigin]())

    def ctx(self) -> DeviceContext[]:
        return self.state[].ctx


@fieldwise_init
struct Allocation(Movable):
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
    var allocation: ArcPointer[Allocation]
    var start: UInt32
    var count: UInt32

    def __is__(self, other: Self) -> Bool:
        return self.allocation is other.allocation and self.start == other.start and self.count == other.count

    def view(self) -> View[Self.T]:
        var address = self.allocation[].storage.unsafe_ptr().unsafe_origin_cast[MutUntrackedOrigin]()
        return View[Self.T](address.unsafe_bitcast[Self.T]().unsafe_offset(Int(self.start)), self.count)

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
    return NativeBuffer[T](ArcPointer(Allocation(queue, storage, [])), 0, count)


def empty[T: Movable & Deinitable](queue: NativeQueue, count: UInt32) raises -> NativeBuffer[T]:
    var buffer = allocate[T](queue, count)
    queue.hold(buffer.allocation[].storage)
    queue.target().enqueue_memset(buffer.allocation[].storage, 0)
    return buffer


def part[T: Movable & Deinitable, //](value: NativeBuffer[T], start: UInt32, count: UInt32) raises -> NativeBuffer[T]:
    if start > value.count or count > value.count - start:
        raise Error("GPU part exceeds the buffer")
    return NativeBuffer[T](value.allocation, value.start + start, count)


def countOf[T: Movable & Deinitable, //](buffer: NativeBuffer[T]) -> UInt32:
    return buffer.count


def capacity[T: Movable & Deinitable, //](buffer: NativeBuffer[T], bytes: UInt32) -> UInt32:
    comptime if align_of[T]() > 16 or size_of[T]() == 0:
        return 0
    else:
        return UInt32(Int(bytes) // size_of[T]())


def firstQueue() raises -> Optional[NativeQueue]:
    if not has_accelerator() or DeviceContext.number_of_devices() == 0:
        return None
    return NativeQueue(DeviceContext())


def upload[T: Movable & Deinitable, //](queue: NativeQueue, values: Span[T, _]) raises -> NativeBuffer[T]:
    if len(values) > Int(UInt32.max):
        raise Error("GPU buffer count exceeds uint32")
    var result = allocate[T](queue, UInt32(len(values)))
    writeTo(queue, result, values)
    return result


def writeTo[T: Movable & Deinitable, //](queue: NativeQueue, buffer: NativeBuffer[T], values: Span[T, _]) raises:
    if Int(buffer.count) != len(values):
        raise Error("GPU write length does not match the buffer")
    if queue.ctx().device().id != buffer.allocation[].home.ctx().device().id:
        raise Error("GPU write uses another device")
    var bytes = size[T](buffer.count)
    if bytes:
        var host = queue.ctx().enqueue_create_host_buffer[.uint8](bytes)
        unsafe_memcpy(dest=host.unsafe_ptr().unsafe_bitcast[T](), src=values.unsafe_ptr(), count=len(values))
        buffer.allocation[].remember(queue)
        queue.order(buffer.allocation[].home)
        queue.copy_in(buffer.bytes(), host)


def write[T: Movable & Deinitable, //](buffer: NativeBuffer[T], values: Span[T, _]) raises:
    writeTo(buffer.allocation[].home, buffer, values)


struct Completion(Movable):
    var event: DeviceEvent
    var entries: List[Snapshot]
    var places: Dict[UInt32, String]

    def __init__(out self, queue: NativeQueue) raises:
        var event = queue.state[].checkpoint()
        self = Self(queue, event, queue.state[].number)

    def __init__(out self, queue: NativeQueue, event: DeviceEvent, number: UInt64):
        self.event = event
        self.entries = queue.state[].collect(number)
        self.places = queue.state[].places.copy()

    def wait(self) raises:
        self.event.synchronize()
        for entry in self.entries:
            var code = entry.slot[0]
            if code == 0:
                continue
            var message = String("GPU failure")
            if code == 1:
                message = "GPU index out of range"
            elif code == 2:
                message = "GPU division by zero"
            elif code == 4:
                message = "Invalid GPU lane"
            elif code == 5:
                message = "GPU numeric overflow or invalid shift"
            elif code == 6:
                message = "Invalid GPU conversion"
            if entry.slot[1] in self.places:
                message += String(" at ", self.places[entry.slot[1]])
            raise Error(message)


@fieldwise_init
struct _Read[T: Movable & Deinitable](Work):
    comptime Result = List[Self.T]
    var completion: Completion
    var host: HostBuffer[DType.uint8]
    var values: List[Self.T]

    def run(deinit self) raises -> Self.Result:
        self.completion.wait()
        if size[Self.T](UInt32(len(self.values))):
            unsafe_memcpy(
                dest=self.values.unsafe_ptr(), src=self.host.unsafe_ptr().unsafe_bitcast[Self.T](),
                count=len(self.values)
            )
        return self.values^


def _into[T: Movable & Deinitable, //](buffer: NativeBuffer[T], var values: List[T]) raises -> _Read[T]:
    if len(values) != Int(buffer.count):
        raise Error("GPU read length does not match the buffer")
    var queue = buffer.allocation[].home
    if queue.state[].recording:
        raise Error("A GPU recording cannot contain a read")
    var bytes = size[T](buffer.count)
    var host = queue.ctx().enqueue_create_host_buffer[.uint8](max(1, bytes))
    if bytes:
        queue.ctx().enqueue_copy(host, buffer.bytes())
    return _Read[T](Completion(queue), host, values^)


def _read[T: Movable & Deinitable, //](buffer: NativeBuffer[T]) raises -> _Read[T]:
    _ = size[T](buffer.count)
    var values = List[T]()
    values.resize(unsafe_uninit_length=Int(buffer.count))
    return _into(buffer, values^)


def downloadInto[T: Movable & Deinitable, //](
    mut loop: Loop, buffer: NativeBuffer[T], var values: List[T]
) -> Pending[List[T]]:
    try:
        return loop.work(_into(buffer, values^))
    except error:
        var result = Pending[List[T]](loop)
        result.sender(loop).fail(String(error))
        return result^


def download[T: Movable & Deinitable, //](mut loop: Loop, buffer: NativeBuffer[T]) -> Pending[List[T]]:
    try:
        return loop.work(_read(buffer))
    except error:
        var result = Pending[List[T]](loop)
        result.sender(loop).fail(String(error))
        return result^


@fieldwise_init
struct Limits(ImplicitlyCopyable, TrivialRegisterPassable):
    var groups: Triple
    var threads: Triple
    var threadsPerGroup: UInt32
    var sharedBytes: UInt32
    var memoryBytes: UInt64


def allQueues() raises -> List[NativeQueue]:
    var result = List[NativeQueue]()
    if has_accelerator():
        for index in range(DeviceContext.number_of_devices()):
            result.append(NativeQueue(DeviceContext(index)))
    return result^


def newQueue(queue: NativeQueue) raises -> NativeQueue:
    return NativeQueue(DeviceContext(Int(queue.ctx().device().id)))


def deviceLimits(queue: NativeQueue) raises -> Limits:
    var ctx = queue.ctx()
    var device = ctx.device()
    var dims = Triple(
        UInt32(device.max_grid_dim_x()), UInt32(device.max_grid_dim_y()), UInt32(device.max_grid_dim_z())
    )
    var threads = Triple(
        UInt32(device.get_attribute(DeviceAttribute.MAX_BLOCK_DIM_X)),
        UInt32(device.get_attribute(DeviceAttribute.MAX_BLOCK_DIM_Y)),
        UInt32(device.get_attribute(DeviceAttribute.MAX_BLOCK_DIM_Z)),
    )
    return Limits(
        dims, threads, UInt32(device.max_threads_per_block()),
        UInt32(device.max_shared_memory_per_block()), UInt64(ctx.get_memory_info()[1])
    )


def supports(queue: NativeQueue, feature: String) raises -> Bool:
    return queue.has(feature)


def room[T: Movable & Deinitable](count: UInt32) -> NativeRoom[T]:
    return NativeRoom[T](count)


@fieldwise_init
struct Waiting(Work):
    comptime Result = NoneType
    var point: Completion

    def run(deinit self) raises -> NoneType:
        self.point.wait()
        return None


def done(mut loop: Loop, queue: NativeQueue) -> Pending[NoneType]:
    try:
        return loop.work(Waiting(Completion(queue)))
    except error:
        var result = Pending[NoneType](loop)
        result.sender(loop).fail(String(error))
        return result^
