from std.time import perf_counter_ns
from std.math import fma
from std.sys.intrinsics import llvm_intrinsic, masked_load


def now() -> Float64:
    return Float64(perf_counter_ns())


def report(name: String, value: Float64):
    print(name, value)


@inline(.always)
def _range(count: Int, start: Int) raises:
    if start > count or count - start < 8:
        raise Error("The vector exceeds the slice")


@inline(.always)
def _load(data: Span[Float32, _], start: Int, checked: Bool) raises -> SIMD[DType.float32, 8]:
    if checked:
        _range(len(data), start)
    return data.unsafe_ptr().unsafe_load[width=8](start)


def handDot(a: Span[Float32, _], b: Span[Float32, _], checked: Bool) raises -> Float32:
    if len(a) % 8 or len(a) != len(b):
        raise Error("dot inputs")
    var total = Float32(0)
    for i in range(0, len(a), 8):
        var product = _load(a, i, checked) * _load(b, i, checked)
        var block = Float32(0)
        comptime for j in range(8):
            block += product[j]
        total += block
    return total


def handAdd(a: Span[Float32, _], b: Span[Float32, _], z: MutSpan[Float32, _], checked: Bool) raises:
    if len(a) % 8 or len(a) != len(b) or len(a) != len(z):
        raise Error("multiply-add inputs")
    for i in range(0, len(a), 8):
        var x = _load(a, i, checked)
        var y = _load(b, i, checked)
        var value = fma(x, y, _load(z, i, checked))
        if checked:
            _range(len(z), i)
        z.unsafe_ptr().unsafe_store[width=8](i, value)


def handLanes(a: Span[Int16, _], output: MutSpan[Int16, _], operation: UInt32) raises:
    if len(a) % 8 or len(a) != len(output):
        raise Error("lane inputs")
    comptime Lanes = SIMD[DType.int16, 8]
    var mask = SIMD[DType.bool, 8](True, False, True, False, True, False, True, False)
    for i in range(0, len(a), 8):
        _range(len(output), i)
        var previous = output.unsafe_ptr().unsafe_load[width=8](i)
        _range(len(a), i)
        var result: Lanes
        if operation == 0:
            var v = a.unsafe_ptr().unsafe_load[width=8](i)
            result = previous + v.shuffle[2, 0, 1, 5, 7, 4, 6, 3]()
        elif operation == 1:
            var v = a.unsafe_ptr().unsafe_load[width=8](i)
            result = llvm_intrinsic["llvm.sadd.sat", Lanes, has_side_effect=False](v, previous)
        else:
            result = previous + masked_load(a.unsafe_ptr().unsafe_offset(i), mask, Lanes(-1))
        _range(len(output), i)
        output.unsafe_ptr().unsafe_store[width=8](i, result)
