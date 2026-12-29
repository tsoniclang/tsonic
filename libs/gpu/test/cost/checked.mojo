from max.gpu import barrier, block_idx, external_memory, global_idx, thread_idx
from max.gpu.host import DeviceBuffer, DeviceContext, DeviceEvent, HostBuffer
from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Work
from std.atomic import Atomic
from std.math import exp
from std.memory import unsafe_stack_allocation
from std.time import perf_counter_ns

comptime Floats = Pointer[Float32, MutUnsafeAnyOrigin]
comptime Values = Pointer[UInt32, MutUnsafeAnyOrigin]
comptime Words = DeviceBuffer[DType.uint32]


# Square side and storage element count.
comptime Shape = SIMD[DType.uint32, 2]


def bad(note: Values):
    var seen = UInt32(0)
    _ = Atomic[UInt32].compare_exchange[
        success_ordering=.relaxed, failure_ordering=.relaxed
    ](note, seen, 1)


def scale(a: Floats, dst: Floats, count: UInt32):
    var i = Int(global_idx.x)
    if i < Int(count):
        dst.unsafe_offset(i)[] = a.unsafe_offset(i)[] * 2


def swiglu(a: Floats, b: Floats, dst: Floats, count: UInt32):
    var i = Int(global_idx.x)
    if i < Int(count):
        var x = a.unsafe_offset(i)[]
        dst.unsafe_offset(i)[] = x / (1 + exp(-x)) * b.unsafe_offset(i)[]


def transpose(a: Floats, dst: Floats, shape: Shape, note: Values):
    var x = UInt32(global_idx.x)
    var y = UInt32(global_idx.y)
    var i = y * shape[0] + x
    var j = x * shape[0] + y
    if i < shape[1] and j < shape[1]:
        dst.unsafe_offset(Int(j))[] = a.unsafe_offset(Int(i))[]
    else:
        bad(note)


def product(a: Floats, b: Floats, dst: Floats, shape: Shape, note: Values):
    var left = unsafe_stack_allocation[64, Float32, address_space=.shared]()
    var right = unsafe_stack_allocation[64, Float32, address_space=.shared]()
    var x = UInt32(global_idx.x)
    var y = UInt32(global_idx.y)
    var column = UInt32(thread_idx.x) % 8
    var line = UInt32(thread_idx.y) % 8
    var row = line * 8
    var n = shape[0]
    var total: Float32 = 0
    var tile: UInt32 = 0
    while tile < (n - 1) // 8 + 1:
        var u = tile * 8 + column
        var v = tile * 8 + line
        var i = y * n + u
        var j = v * n + x
        var q: Float32 = 0
        if y < n and u < n:
            if i < shape[1]:
                q = a.unsafe_offset(Int(i))[]
            else:
                bad(note)
        left.unsafe_offset(Int(row + column))[] = q
        q = 0
        if x < n and v < n:
            if j < shape[1]:
                q = b.unsafe_offset(Int(j))[]
            else:
                bad(note)
        right.unsafe_offset(Int(row + column))[] = q
        barrier()
        var k: UInt32 = 0
        while k < 8:
            if row + k >= 64 or k * 8 + column >= 64:
                bad(note)
            else:
                total += left.unsafe_offset(Int(row + k))[] * right.unsafe_offset(Int(k * 8 + column))[]
            k += 1
        barrier()
        tile += 1
    if x < n and y < n:
        var at = y * n + x
        if at < shape[1]:
            dst.unsafe_offset(Int(at))[] = total
        else:
            bad(note)


def point[dtype: DType](src: DeviceBuffer[dtype], i: Int) raises -> Scalar[dtype]:
    var one = src.create_sub_buffer[dtype](i, 1)
    with one.map_to_host() as row:
        return row[0]


def report(name: String, start: Int, reps: Int):
    print(name, Float64(perf_counter_ns() - start) / (Float64(reps) * 1000))


def matrices(ctx: DeviceContext, n: Int, note: Words) raises:
    var count = n * n
    var shape = Shape(UInt32(n), UInt32(count))
    var left = ctx.enqueue_create_buffer[DType.float32](count)
    var right = ctx.enqueue_create_buffer[DType.float32](count)
    var dst = ctx.enqueue_create_buffer[DType.float32](count)
    left.enqueue_fill(0.5)
    right.enqueue_fill(0.25)
    ctx.synchronize()
    var start = perf_counter_ns()
    for _ in range(400):
        ctx.enqueue_function[scale](left, dst, shape[1], grid_dim=count // 1024, block_dim=1024)
    ctx.synchronize()
    report("map", start, 400)
    if point(dst, 0) != 1:
        raise Error("map")
    start = perf_counter_ns()
    for _ in range(400):
        ctx.enqueue_function[swiglu](left, right, dst, shape[1], grid_dim=count // 1024, block_dim=1024)
    ctx.synchronize()
    report("zip", start, 400)
    var x = point(dst, 0)
    if not (0.07780 < x and x < 0.07782):
        raise Error("zip")
    start = perf_counter_ns()
    for _ in range(100):
        dst = ctx.enqueue_create_buffer[DType.float32](count)
        ctx.enqueue_function[transpose](left, dst, shape, note, grid_dim=(1, n), block_dim=(n, 1))
    ctx.synchronize()
    report("transpose", start, 100)
    if point(dst, count - 1) != 0.5:
        raise Error("transpose")
    start = perf_counter_ns()
    for _ in range(8):
        dst = ctx.enqueue_create_buffer[DType.float32](count)
        ctx.enqueue_function[product](
            left, right, dst, shape, note, grid_dim=(n // 8, n // 8), block_dim=(8, 8)
        )
    ctx.synchronize()
    report("multiply", start, 8)
    if point(dst, count - 1) != 128:
        raise Error("multiply")


def prepare(data: Values, count: UInt32):
    var i = UInt32(global_idx.x)
    if i < count:
        data.unsafe_offset(Int(i))[] = 1023 - i % 1024


def combine[op: Int](a: UInt32, b: UInt32) -> UInt32:
    comptime if op == 0:
        return a + b
    elif op == 1:
        return min(a, b)
    else:
        return max(a, b)


def tile[op: Int](src: Values, dst: Values, count: UInt32, lanes: UInt32, note: Values):
    var cells = external_memory[UInt32, address_space=.shared, alignment=16]()
    var lane = UInt32(thread_idx.x)
    var group = UInt32(block_idx.x)
    var left = UInt32(global_idx.x) * 2
    if left < count:
        var value = src.unsafe_offset(Int(left))[]
        if left + 1 < count:
            value = combine[op](value, src.unsafe_offset(Int(left + 1))[])
        if lane < lanes:
            cells.unsafe_offset(Int(lane))[] = value
        else:
            bad(note)
    var remaining = count - group * lanes * 2
    var span: UInt32 = 1
    while span < lanes:
        barrier()
        if (lane & (span * 2 - 1)) == 0 and (lane + span) * 2 < remaining:
            if lane + span < lanes:
                var a = cells.unsafe_offset(Int(lane))[]
                var b = cells.unsafe_offset(Int(lane + span))[]
                cells.unsafe_offset(Int(lane))[] = combine[op](a, b)
            else:
                bad(note)
        span *= 2
    if lane == 0:
        if group < (count - 1) // (2 * lanes) + 1:
            dst.unsafe_offset(Int(group))[] = cells[]
        else:
            bad(note)


@fieldwise_init
struct Read(Work):
    comptime Result = UInt32
    var event: DeviceEvent
    var host: HostBuffer[DType.uint32]
    var value: HostBuffer[DType.uint32]

    def run(deinit self) raises -> UInt32:
        self.event.synchronize()
        if self.host[0] != 0:
            raise Error("Invalid index at ", self.host[1])
        return self.value[0]


def checked(ctx: DeviceContext, src: Words, note: Words, mut loop: Loop) raises -> UInt32:
    var value = ctx.enqueue_create_host_buffer[.uint32](1)
    var host = ctx.enqueue_create_host_buffer[.uint32](len(note))
    ctx.enqueue_copy(value, src)
    ctx.enqueue_copy(host, note)
    ctx.enqueue_memset(note, 0)
    var event = ctx.create_event()
    ctx.stream().record_event(event)
    try:
        return loop.finish(loop.work(Read(event, host, value)), "read")
    except failure:
        raise Error(failure.text)


def folded[op: Int, direct: Bool](ctx: DeviceContext, data: Words, note: Words, mut loop: Loop) raises -> UInt32:
    var src = data.create_sub_buffer[.uint32](0, len(data))
    var n = len(src)
    var lanes = 128
    var first = (n - 1) // (2 * lanes) + 1
    var second = (first - 1) // (2 * lanes) + 1
    var space = ctx.enqueue_create_buffer[DType.uint32](first + second)
    var offset = 0
    while n > 1:
        var count = (n - 1) // (2 * lanes) + 1
        var target = space.create_sub_buffer[.uint32](offset, count)
        ctx.enqueue_function[tile[op]](
            src, target, UInt32(n), UInt32(lanes), note,
            grid_dim=count, block_dim=lanes, shared_mem_bytes=lanes * 4
        )
        src = target^
        n = count
        offset = first if offset == 0 else 0
    comptime if direct:
        return point(src, 0)
    else:
        return checked(ctx, src, note, loop)


def fold[op: Int, direct: Bool](ctx: DeviceContext, data: Words, note: Words, mut loop: Loop, name: String) raises:
    var expected = UInt32(536346624 if op == 0 else (0 if op == 1 else 1023))
    var value: UInt32 = 0
    var start = perf_counter_ns()
    for _ in range(40):
        value = folded[op, direct](ctx, data, note, loop)
    report(name, start, 40)
    if value != expected:
        raise Error(name)


def totals(src: Values, dst: Values, count: UInt32, stride: UInt32, note: Values):
    var i = UInt32(global_idx.x)
    if i < count:
        var value = src.unsafe_offset(Int(i))[]
        if i >= stride:
            value += src.unsafe_offset(Int(i - stride))[]
        dst.unsafe_offset(Int(i))[] = value


def merge(src: Values, dst: Values, count: UInt32, width: UInt32, note: Values):
    var i = UInt32(global_idx.x)
    if i >= count:
        return
    var right = (i & width) != 0
    var offset = i & (width - 1)
    var begin = i - offset - (width if right else 0)
    var left_count = min(count - begin, width)
    var right_count = min(count - begin - left_count, width)
    var other = begin if right else begin + left_count
    var low: UInt32 = 0
    var high = left_count if right else right_count
    var value = src.unsafe_offset(Int(i))[]
    while low < high:
        var mid = low + (high - low) // 2
        if other + mid >= count:
            bad(note)
            return
        var opposite = src.unsafe_offset(Int(other + mid))[]
        if (opposite <= value if right else opposite < value):
            low = mid + 1
        else:
            high = mid
    var index = begin + offset + low
    if index < count:
        dst.unsafe_offset(Int(index))[] = value
    else:
        bad(note)


def passes[sorting: Bool](ctx: DeviceContext, source: Words, note: Words) raises -> Words:
    var n = len(source)
    var data = source.create_sub_buffer[.uint32](0, n)
    var dst = ctx.enqueue_create_buffer[DType.uint32](n)
    var stride = 1
    while stride < n:
        comptime if sorting:
            ctx.enqueue_function[merge](
                data, dst, UInt32(n), UInt32(stride), note, grid_dim=n // 1024, block_dim=1024
            )
        else:
            ctx.enqueue_function[totals](
                data, dst, UInt32(n), UInt32(stride), note, grid_dim=n // 1024, block_dim=1024
            )
        if stride >= n - stride:
            return dst^
        if stride == 1:
            data = ctx.enqueue_create_buffer[DType.uint32](n)
        data, dst = dst^, data^
        stride *= 2
    return data^


def flags(src: Values, dst: Values, count: UInt32):
    var i = UInt32(global_idx.x)
    if i < count:
        dst.unsafe_offset(Int(i))[] = 1 if src.unsafe_offset(Int(i))[] % 2 == 0 else 0


def scatter(src: Values, keep: Values, sums: Values, output: Values, count: UInt32):
    var i = UInt32(global_idx.x)
    if i < count and keep.unsafe_offset(Int(i))[] != 0:
        var index = sums.unsafe_offset(Int(i))[] - 1
        if index < count:
            output.unsafe_offset(Int(index))[] = src.unsafe_offset(Int(i))[]


def select(ctx: DeviceContext, data: Words, note: Words) raises -> Words:
    var n = len(data)
    var keep = ctx.enqueue_create_buffer[DType.uint32](n)
    ctx.enqueue_function[flags](data, keep, UInt32(n), grid_dim=n // 1024, block_dim=1024)
    var sums = passes[False](ctx, keep, note)
    var output = ctx.enqueue_create_buffer[DType.uint32](n)
    ctx.enqueue_function[scatter](
        data, keep, sums, output, UInt32(n), grid_dim=n // 1024, block_dim=1024
    )
    var count = Int(point(sums, n - 1))
    return output.create_sub_buffer[.uint32](0, count)


def ordered(ctx: DeviceContext, data: Words, note: Words) raises:
    var result = data.create_sub_buffer[.uint32](0, len(data))
    var start = perf_counter_ns()
    for _ in range(12):
        result = passes[False](ctx, data, note)
    ctx.synchronize()
    report("scan", start, 12)
    if point(result, len(result) - 1) != 536346624:
        raise Error("scan")
    start = perf_counter_ns()
    for _ in range(12):
        result = select(ctx, data, note)
    report("filter", start, 12)
    if len(result) != len(data) // 2 or point(result, 0) != 1022:
        raise Error("filter")
    start = perf_counter_ns()
    for _ in range(2):
        result = passes[True](ctx, data, note)
    ctx.synchronize()
    report("sort", start, 2)
    if point(result, 0) != 0 or point(result, len(result) - 1) != 1023:
        raise Error("sort")


def measurements(mut loop: Loop) raises:
    var ctx = DeviceContext()
    var n = 1024
    var count = n * n
    var data = ctx.enqueue_create_buffer[DType.uint32](count)
    var note = ctx.enqueue_create_buffer[DType.uint32](2)
    note.enqueue_fill(0)
    ctx.enqueue_function[prepare](data, UInt32(count), grid_dim=count // 1024, block_dim=1024)
    ctx.synchronize()
    for _ in range(16):
        matrices(ctx, n, note)
        fold[0, False](ctx, data, note, loop, "reduce")
        fold[0, False](ctx, data, note, loop, "sum")
        fold[1, False](ctx, data, note, loop, "min")
        fold[2, False](ctx, data, note, loop, "max")
        fold[0, True](ctx, data, note, loop, "direct-reduce")
        fold[0, True](ctx, data, note, loop, "direct-sum")
        fold[1, True](ctx, data, note, loop, "direct-min")
        fold[2, True](ctx, data, note, loop, "direct-max")
        ordered(ctx, data, note)
        if point(note, 0) != 0:
            raise Error("index out of range")


def main() raises:
    var loop = Loop()
    try:
        measurements(loop)
    finally:
        try:
            loop^.end()
        except failure:
            raise Error(failure.text)
