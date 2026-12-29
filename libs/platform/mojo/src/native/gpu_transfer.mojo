from max.gpu import global_idx
from max.gpu.host import HostBuffer
from std.memory import MaybeUninit, unsafe_memcpy
from std.sys import size_of
from .gpu_memory import NativeQueue, NativeBuffer, size


def enablePeer(target: NativeQueue, source: NativeQueue) raises:
    target.ctx().enable_peer_access(source.ctx())


def order(target: NativeQueue, source: NativeQueue) raises:
    target.ctx().enqueue_wait_for(source.ctx())


def blit[T: Movable & Deinitable, //](target: NativeBuffer[T], source: NativeBuffer[T]) raises:
    if target.count != source.count:
        raise Error("Incompatible device copy lengths")
    if not size[T](target.count):
        return
    var queue = target.allocation[].home
    if queue is source.allocation[].home:
        queue.blit(target.bytes(), source.bytes())
    else:
        source.allocation[].remember(queue)
        queue.ctx().enqueue_copy_no_cross_stream_sync(target.bytes(), source.bytes())


def repeat[T: Movable & Deinitable, //](buffer: NativeBuffer[T], value: T) raises:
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
        queue.state[].issued.pins.append(host)
        ctx.enqueue_copy(first, host)
        if buffer.count == 1:
            return
        var data = bytes.unsafe_ptr()
        var count = buffer.count
        def spread() {var}:
            var i = Int(global_idx.x) + 1
            if i < Int(count):
                comptime for j in range(size_of[T]()):
                    data[unsafe_offset=i * size_of[T]() + j] = data[unsafe_offset=j]
        ctx.enqueue_closure(spread, grid_dim=(Int(count) - 2) // 256 + 1, block_dim=256)


@fieldwise_init
struct Pin[T: Movable & Deinitable](Movable):
    var home: NativeQueue
    var count: UInt32
    var data: HostBuffer[DType.uint8]


def pin[T: Movable & Deinitable](queue: NativeQueue, count: UInt32, clear: Bool) raises -> Pin[T]:
    var data = queue.ctx().enqueue_create_host_buffer[.uint8](max(1, size[T](count)))
    if clear:
        for i in range(len(data)):
            data[i] = 0
    return Pin[T](queue, count, data)


def snapshot[T: Movable & Deinitable, //](queue: NativeQueue, values: Span[T, _]) raises -> Pin[T]:
    if len(values) > Int(UInt32.max):
        raise Error("GPU snapshot exceeds uint32")
    var result = pin[T](queue, UInt32(len(values)), False)
    if size[T](result.count):
        unsafe_memcpy(dest=result.data.unsafe_ptr().unsafe_bitcast[T](), src=values.unsafe_ptr(), count=len(values))
    return result^


def clonePin[T: Movable & Deinitable, //](data: Pin[T]) raises -> Pin[T]:
    var result = pin[T](data.home, data.count, False)
    if size[T](data.count):
        unsafe_memcpy(dest=result.data.unsafe_ptr(), src=data.data.unsafe_ptr(), count=len(data.data))
    return result^


def _offset[T: Movable & Deinitable, //](data: Pin[T], index: UInt32) raises -> Int:
    if index >= data.count:
        raise Error("GPU staging index out of range")
    return size[T](index)


def pinnedLoad[T: Movable & Deinitable, //](data: Pin[T], index: UInt32) raises -> T:
    var start = data.data.unsafe_ptr().unsafe_offset(_offset(data, index))
    var result = MaybeUninit[T]()
    unsafe_memcpy(dest=result.unsafe_ptr().unsafe_bitcast[UInt8](), src=start, count=size_of[T]())
    return result^.unsafe_assume_init()


def pinnedStore[T: Movable & Deinitable, //](mut data: Pin[T], index: UInt32, value: T) raises:
    var start = data.data.unsafe_ptr().unsafe_offset(_offset(data, index))
    unsafe_memcpy(dest=start, src=Pointer(to=value).unsafe_bitcast[UInt8](), count=size_of[T]())


def sendPin[T: Movable & Deinitable, //](queue: NativeQueue, buffer: NativeBuffer[T], data: Pin[T]) raises:
    if buffer.count != data.count:
        raise Error("Incompatible upload length")
    if size[T](data.count):
        buffer.allocation[].remember(queue)
        queue.order(buffer.allocation[].home)
        queue.copy_in(buffer.bytes(), data.data)


def readPin[T: Movable & Deinitable, //](buffer: NativeBuffer[T], data: Pin[T]) raises:
    if buffer.count != data.count:
        raise Error("Incompatible download length")
    if size[T](data.count):
        var queue = buffer.allocation[].home
        queue.state[].issued.pins.append(data.data)
        queue.ctx().enqueue_copy(data.data, buffer.bytes())


def materializeInto[T: Movable & Deinitable, //](data: Pin[T], var values: List[T]) raises -> List[T]:
    if len(values) != Int(data.count):
        raise Error("Incompatible destination length")
    if size[T](data.count):
        unsafe_memcpy(dest=values.unsafe_ptr(), src=data.data.unsafe_ptr().unsafe_bitcast[T](), count=len(values))
    return values^


def materialize[T: Movable & Deinitable, //](data: Pin[T]) raises -> List[T]:
    var values = List[T](capacity=Int(data.count))
    for i in range(Int(data.count)):
        values.append(pinnedLoad(data, UInt32(i)))
    return values^
