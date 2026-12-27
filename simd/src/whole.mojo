from std.sys.intrinsics import llvm_intrinsic
from tsonic_runtime.number import numeric_type
from .vector import _width


@inline(.always)
def _op[D: DType, W: SIMDLength, //, name: StaticString](
    a: SIMD[D, W], b: SIMD[D, W], distance: UInt32
) -> SIMD[D, W]:
    comptime if name == "and":
        return a & b
    elif name == "left":
        return a << SIMD[D, W](Scalar[D](distance))
    elif D.is_signed():
        return llvm_intrinsic["llvm.sadd.sat", SIMD[D, W], has_side_effect=False](a, b)
    else:
        return llvm_intrinsic["llvm.uadd.sat", SIMD[D, W], has_side_effect=False](a, b)


@inline(.always)
def _apply[T: TrivialRegisterPassable, N: Int, //, name: StaticString](
    a: Array[T, N], b: Array[T, N], distance: UInt32
) -> Array[T, N]:
    comptime S = Scalar[numeric_type[T]()]
    comptime W = _width(N)
    var result = a.copy()
    var x = Pointer(to=a).unsafe_bitcast[S]()
    var y = Pointer(to=b).unsafe_bitcast[S]()
    var z = Pointer(to=result).unsafe_bitcast[S]()
    for i in range(0, N - W + 1, W):
        z.unsafe_store[width=W](i, _op[name](x.unsafe_load[width=W](i), y.unsafe_load[width=W](i), distance))
    for i in range(N - N % W, N):
        z[unsafe_offset=i] = _op[name](x[unsafe_offset=i], y[unsafe_offset=i], distance)
    return result^


@inline(.always)
def intersection[T: TrivialRegisterPassable, N: Int](a: Array[T, N], b: Array[T, N]) -> Array[T, N]:
    return _apply["and"](a, b, 0)


@inline(.always)
def leftShift[T: TrivialRegisterPassable, N: Int](a: Array[T, N], distance: UInt32) -> Array[T, N]:
    return _apply["left"](a, a, distance)


@inline(.always)
def limitedSum[T: TrivialRegisterPassable, N: Int](
    a: Array[T, N], b: Array[T, N], kind: UInt8
) -> Array[T, N]:
    return _apply["saturate"](a, b, 0)
