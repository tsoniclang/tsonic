from std.bit import count_leading_zeros, count_trailing_zeros
from std.sys import is_nvidia_gpu, llvm_intrinsic
from std.memory import unsafe_stack_allocation
from max.gpu import WARP_SIZE, barrier
from max.gpu.primitives.warp import shuffle_idx, vote
from .memory import Note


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
    barrier()
    if index < waves:
        var subtotal = scratch[unsafe_offset=Int(index)]
        var result = wave_value[op](subtotal, lane)
        scratch[unsafe_offset=Int(index)] = result
    barrier()
    var answer = scratch[unsafe_offset=Int(wave)]
    barrier()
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
    barrier()
    var result = Scalar[D](0)
    if source < count:
        result = scratch[unsafe_offset=Int(source)]
    barrier()
    return result
