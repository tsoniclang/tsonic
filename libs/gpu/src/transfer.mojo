from max.gpu import global_idx
from max.gpu.host import HostBuffer
from std.memory import ArcPointer, MaybeUninit, unsafe_memcpy
from std.sys import size_of
from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Pending, Work
from .memory import Completion, NativeBuffer, NativeQueue, size


def fill[T: Movable & Deinitable, //](buffer: NativeBuffer[T], value: T) raises:
    if size[T](buffer.count) == 0:
        return
    var queue = buffer.allocation[].home
    if queue.state[].recording:
        var snap = queue.ctx().enqueue_create_host_buffer[.uint8](size_of[T]())
        unsafe_memcpy(dest=snap.unsafe_ptr(), src=Pointer(to=value).unsafe_bitcast[UInt8](), count=size_of[T]())
        queue.copy_in(buffer.bytes(), snap)
        return
    var ctx = queue.ctx()
    comptime if size_of[T]() == 1:
        ctx.enqueue_memset(buffer.bytes(), Pointer(to=value).unsafe_bitcast[UInt8]()[])
    else:
        var host = queue.ctx().enqueue_create_host_buffer[.uint8](size_of[T]())
        unsafe_memcpy(dest=host.unsafe_ptr(), src=Pointer(to=value).unsafe_bitcast[UInt8](), count=size_of[T]())
        var bytes = buffer.bytes()
        var first = bytes.create_sub_buffer[.uint8](0, size_of[T]())
        ctx.enqueue_copy(first, host)
        if buffer.count == 1:
            return
        var data = bytes.unsafe_ptr()
        var count = buffer.count
        def repeat() {var}:
            var i = Int(global_idx.x) + 1
            if i < Int(count):
                comptime for j in range(size_of[T]()):
                    data[unsafe_offset=i * size_of[T]() + j] = data[unsafe_offset=j]
        ctx.enqueue_closure(repeat, grid_dim=(Int(count) - 2) // 256 + 1, block_dim=256)


def copyTo[T: Movable & Deinitable, //](source: NativeBuffer[T], destination: NativeBuffer[T]) raises:
    if source.count != destination.count:
        raise Error("GPU copy lengths differ")
    var bytes = size[T](source.count)
    if bytes == 0 or (source is destination):
        return
    var from_ctx = source.allocation[].home.ctx()
    var to_queue = destination.allocation[].home
    var to_ctx = to_queue.ctx()
    var src = source.bytes()
    var dst = destination.bytes()
    if from_ctx != to_ctx and (Bool(to_queue.state[].recording) or Bool(source.allocation[].home.state[].recording)):
        raise Error("Recorded copies must use a single queue")
    if (
        (source.allocation is destination.allocation)
        and source.start < destination.start + source.count
        and destination.start < source.start + source.count
    ):
        var tmp = from_ctx.enqueue_create_buffer[.uint8](bytes)
        to_queue.blit(tmp, src)
        to_queue.blit(dst, tmp)
        return
    if from_ctx == to_ctx:
        to_queue.blit(dst, src)
        return
    if from_ctx.device().id != to_ctx.device().id:
        if not to_ctx.device().can_access_peer(from_ctx.device()):
            var pinned = from_ctx.enqueue_create_host_buffer[.uint8](bytes)
            from_ctx.enqueue_copy(pinned, src)
            to_ctx.enqueue_wait_for(from_ctx)
            to_ctx.enqueue_copy(dst, pinned)
            from_ctx.enqueue_wait_for(to_ctx)
            return
        to_ctx.enable_peer_access(from_ctx)
    source.allocation[].remember(to_queue)
    if from_ctx != to_ctx:
        to_ctx.enqueue_wait_for(from_ctx)
    to_ctx.enqueue_copy_no_cross_stream_sync(dst, src)


@fieldwise_init
struct _Pinned(Movable):
    var home: NativeQueue
    var data: HostBuffer[DType.uint8]
    var issued: Bool


struct Staging[T: Movable & Deinitable](Movable):
    var _size: UInt32
    var _storage: ArcPointer[_Pinned]

    def __init__(out self, queue: NativeQueue, count: UInt32) raises:
        self._size = count
        var data = queue.ctx().enqueue_create_host_buffer[.uint8](max(1, size[Self.T](count)))
        for i in range(len(data)):
            data[i] = 0
        self._storage = ArcPointer(_Pinned(queue, data, False))

    def count(self) -> UInt32:
        return self._size

    def _check(self, buffer: NativeBuffer[Self.T]) raises:
        if self._size != buffer.count:
            raise Error("GPU staging length does not match the buffer")
        if not (self._storage[].home is buffer.allocation[].home):
            raise Error("GPU staging and buffer must use the same queue")

    def load(self, index: UInt32) raises -> Self.T:
        if index >= self._size:
            raise Error("GPU staging index out of range")
        var start = self._storage[].data.unsafe_ptr().unsafe_offset(size[Self.T](index))
        var result = MaybeUninit[Self.T]()
        unsafe_memcpy(dest=result.unsafe_ptr().unsafe_bitcast[UInt8](), src=start, count=size_of[Self.T]())
        return result^.unsafe_assume_init()

    def store(mut self, index: UInt32, value: Self.T) raises:
        if index >= self._size:
            raise Error("GPU staging index out of range")
        ref pinned = self._storage[]
        if pinned.issued:
            var data = pinned.home.ctx().enqueue_create_host_buffer[.uint8](len(pinned.data))
            unsafe_memcpy(dest=data.unsafe_ptr(), src=pinned.data.unsafe_ptr(), count=len(data))
            pinned.data = data
            pinned.issued = False
        var start = pinned.data.unsafe_ptr().unsafe_offset(size[Self.T](index))
        unsafe_memcpy(dest=start, src=Pointer(to=value).unsafe_bitcast[UInt8](), count=size_of[Self.T]())


def staging[T: Movable & Deinitable](queue: NativeQueue, count: UInt32) raises -> Staging[T]:
    return Staging[T](queue, count)


def stageWrite[T: Movable & Deinitable, //](buffer: NativeBuffer[T], values: Staging[T]) raises:
    values._check(buffer)
    if size[T](buffer.count):
        values._storage[].issued = True
        var home = values._storage[].home
        home.copy_in(buffer.bytes(), values._storage[].data)


@fieldwise_init
struct _StageRead[T: Movable & Deinitable](Work):
    comptime Result = Staging[Self.T]
    var completion: Completion
    var output: Staging[Self.T]

    def run(deinit self) raises -> Self.Result:
        self.completion.wait()
        self.output._storage[].issued = False
        return self.output^


def _staged[T: Movable & Deinitable, //](buffer: NativeBuffer[T], var values: Staging[T]) raises -> _StageRead[T]:
    values._check(buffer)
    var queue = buffer.allocation[].home
    if queue.state[].recording:
        raise Error("A GPU recording cannot contain a read")
    if size[T](buffer.count):
        queue.ctx().enqueue_copy(values._storage[].data, buffer.bytes())
    return _StageRead[T](Completion(queue), values^)


def stageRead[T: Movable & Deinitable, //](
    mut loop: Loop, buffer: NativeBuffer[T], var values: Staging[T]
) -> Pending[Staging[T]]:
    try:
        return loop.work(_staged(buffer, values^))
    except error:
        var result = Pending[Staging[T]](loop)
        result.sender(loop).fail(String(error))
        return result^
