from std.math import fma
from std.sys.intrinsics import masked_load
from std.memory import unsafe_memcpy
from tsonic_runtime.number import numeric_type


def _width(n: Int) -> Int:
    var width = 1
    while width < 16 and width * 2 <= n:
        width *= 2
    return width


def _operation[D: DType, width: SIMDLength, //, op: StaticString](
    left: SIMD[D, width], right: SIMD[D, width], addend: SIMD[D, width]
) -> SIMD[D, width]:
    comptime if op == "plus":
        return left + right
    elif op == "minus":
        return left - right
    elif op == "multiplyAdd":
        comptime if D.is_floating_point():
            return fma(left, right, addend)
        else:
            return left * right + addend
    else:
        return left * right


@inline(.always)
def loaded[T: TrivialRegisterPassable, N: Int](
    values: Span[T, _], start: UInt32, count: UInt32, kind: UInt8
) -> Array[T, N]:
    comptime S = Scalar[numeric_type[T]()]
    var result = Array[T, N](fill=rebind[T](S(0)))
    comptime if N == _width(N):
        var vector = values.unsafe_ptr().unsafe_bitcast[S]().unsafe_load[width=N](Int(start))
        Pointer(to=result).unsafe_bitcast[S]().unsafe_store[width=N](0, vector)
    elif N > 0:
        unsafe_memcpy(dest=Pointer(to=result).unsafe_bitcast[T](), src=values.unsafe_ptr().unsafe_offset(Int(start)), count=N)
    return result^


struct Packed[T: TrivialRegisterPassable, N: Int](ImplicitlyCopyable):
    var _data: Array[Self.T, Self.N]

    def __init__(out self, values: Array[Self.T, Self.N], kind: UInt8):
        self._data = values.copy()

    def __init__(out self, *, copy: Self):
        self._data = copy._data.copy()

    def lane(self, index: UInt32) -> Self.T:
        return Pointer(to=self._data).unsafe_bitcast[Self.T]()[unsafe_offset=Int(index)]

    def lanes(self) -> Array[Self.T, Self.N]:
        return self._data.copy()

    @inline(.always)
    def ordered(self) -> Self.T:
        comptime S = Scalar[numeric_type[Self.T]()]
        var total = S(0)
        var data = Pointer(to=self._data).unsafe_bitcast[S]()
        comptime if Self.N <= 16:
            comptime for i in range(Self.N):
                total += data[unsafe_offset=i]
        else:
            for i in range(Self.N):
                total += data[unsafe_offset=i]
        return rebind[Self.T](total)

    @inline(.always)
    def store(self, values: MutSpan[Self.T, _], start: UInt32):
        comptime if Self.N > 0:
            var data = Pointer(to=self._data).unsafe_bitcast[Self.T]()
            unsafe_memcpy(dest=values.unsafe_ptr().unsafe_offset(Int(start)), src=data, count=Self.N)

    @inline(.always)
    def _pair[op: StaticString](self, other: Self, addend: Self) -> Array[Self.T, Self.N]:
        comptime dtype = numeric_type[Self.T]()
        comptime S = Scalar[dtype]
        comptime width = _width(Self.N)
        var result = self._data.copy()
        var a = Pointer(to=self._data).unsafe_bitcast[S]()
        var b = Pointer(to=other._data).unsafe_bitcast[S]()
        var z = Pointer(to=addend._data).unsafe_bitcast[S]()
        var c = Pointer(to=result).unsafe_bitcast[S]()
        for i in range(0, Self.N - width + 1, width):
            var x = a.unsafe_load[width=width](i)
            var y = b.unsafe_load[width=width](i)
            c.unsafe_store[width=width](i, _operation[op](x, y, z.unsafe_load[width=width](i)))
        for i in range(Self.N - Self.N % width, Self.N):
            c[unsafe_offset=i] = _operation[op](a[unsafe_offset=i], b[unsafe_offset=i], z[unsafe_offset=i])
        return result^

    def plus(self, other: Self) -> Array[Self.T, Self.N]:
        return self._pair["plus"](other, self)

    def minus(self, other: Self) -> Array[Self.T, Self.N]:
        return self._pair["minus"](other, self)

    def times(self, other: Self) -> Array[Self.T, Self.N]:
        return self._pair["times"](other, self)

    def multiplyAdd(self, multiplier: Self, addend: Self) -> Array[Self.T, Self.N]:
        return self._pair["multiplyAdd"](multiplier, addend)

    @inline(.always)
    def _compare[equal: Bool](self, other: Self) -> Array[UInt8, Self.N]:
        comptime S = Scalar[numeric_type[Self.T]()]
        comptime width = _width(Self.N)
        var result = Array[UInt8, Self.N](fill=0)
        var a = Pointer(to=self._data).unsafe_bitcast[S]()
        var b = Pointer(to=other._data).unsafe_bitcast[S]()
        var c = Pointer(to=result).unsafe_bitcast[UInt8]()
        for i in range(0, Self.N - width + 1, width):
            var x = a.unsafe_load[width=width](i)
            var y = b.unsafe_load[width=width](i)
            comptime if equal:
                c.unsafe_store[width=width](i, x.eq(y).cast[DType.uint8]())
            else:
                c.unsafe_store[width=width](i, x.lt(y).cast[DType.uint8]())
        for i in range(Self.N - Self.N % width, Self.N):
            comptime if equal:
                c[unsafe_offset=i] = UInt8(a[unsafe_offset=i] == b[unsafe_offset=i])
            else:
                c[unsafe_offset=i] = UInt8(a[unsafe_offset=i] < b[unsafe_offset=i])
        return result^

    def less(self, other: Self) -> Array[UInt8, Self.N]:
        return self._compare[False](other)

    def equal(self, other: Self) -> Array[UInt8, Self.N]:
        return self._compare[True](other)

    @inline(.always)
    def choose(self, bits: Array[UInt8, Self.N], other: Self) -> Array[Self.T, Self.N]:
        comptime S = Scalar[numeric_type[Self.T]()]
        comptime width = _width(Self.N)
        var result = self._data.copy()
        var a = Pointer(to=self._data).unsafe_bitcast[S]()
        var b = Pointer(to=other._data).unsafe_bitcast[S]()
        var c = Pointer(to=result).unsafe_bitcast[S]()
        var mask = Pointer(to=bits).unsafe_bitcast[UInt8]()
        for i in range(0, Self.N - width + 1, width):
            var x = a.unsafe_load[width=width](i)
            var y = b.unsafe_load[width=width](i)
            var take = mask.unsafe_load[width=width](i).ne(0)
            c.unsafe_store[width=width](i, take.select(x, y))
        for i in range(Self.N - Self.N % width, Self.N):
            if mask[unsafe_offset=i] == 0:
                c[unsafe_offset=i] = b[unsafe_offset=i]
        return result^


def typedLane[T: TrivialRegisterPassable, U: TrivialRegisterPassable, //](value: T, destination: U) -> U:
    comptime if T == U:
        return rebind[U](value)
    else:
        return destination


@inline(.always)
def reordered[T: TrivialRegisterPassable, N: Int](
    values: Array[T, N], positions: Array[UInt32, N]
) -> Array[T, N]:
    var result = values.copy()
    var source = Pointer(to=values).unsafe_bitcast[T]()
    comptime if N == _width(N):
        comptime S = Scalar[numeric_type[T]()]
        var data = source.unsafe_bitcast[S]().unsafe_load[width=N](0)
        var shuffled = data
        comptime for i in range(N):
            shuffled[i] = data[Int(positions[i])]
        Pointer(to=result).unsafe_bitcast[S]().unsafe_store[width=N](0, shuffled)
    elif N <= 16:
        comptime for i in range(N):
            result[i] = source[unsafe_offset=Int(positions[i])]
    else:
        for i in range(N):
            result[i] = source[unsafe_offset=Int(positions[i])]
    return result^


@inline(.always)
def within[N: Int](positions: Array[UInt32, N], count: UInt32) -> Bool:
    comptime W = _width(N)
    var data = Pointer(to=positions).unsafe_bitcast[UInt32]()
    for i in range(0, N - W + 1, W):
        if data.unsafe_load[width=W](i).reduce_max() >= count:
            return False
    for i in range(N - N % W, N):
        if data[unsafe_offset=i] >= count:
            return False
    return True


@inline(.always)
def masked[T: TrivialRegisterPassable, N: Int](
    source: Span[T, _], start: UInt32, bits: Array[UInt8, N], fallback: Array[T, N]
) -> Array[T, N]:
    comptime S = Scalar[numeric_type[T]()]
    comptime W = _width(N)
    var result = fallback.copy()
    var mask = Pointer(to=bits).unsafe_bitcast[UInt8]()
    var dest = Pointer(to=result).unsafe_bitcast[S]()
    for i in range(0, N - W + 1, W):
        var take = mask.unsafe_load[width=W](i).ne(0)
        if take.reduce_or():
            var data = source.unsafe_ptr().unsafe_bitcast[S]().unsafe_offset(Int(start) + i)
            var value = masked_load(data, take, dest.unsafe_load[width=W](i))
            dest.unsafe_store[width=W](i, value)
    for i in range(N - N % W, N):
        if mask[unsafe_offset=i]:
            result[i] = source.unsafe_get(Int(start) + i)
    return result^


@inline(.always)
def gathered[T: TrivialRegisterPassable, N: Int](
    values: Span[T, _], positions: Array[UInt32, N], kind: UInt8
) -> Array[T, N]:
    comptime S = Scalar[numeric_type[T]()]
    comptime width = _width(N)
    var result = Array[T, N](fill=rebind[T](S(0)))
    comptime if N > 0:
        var source = values.unsafe_ptr().unsafe_bitcast[S]()
        var offsets = Pointer(to=positions).unsafe_bitcast[UInt32]()
        var dest = Pointer(to=result).unsafe_bitcast[S]()
        for i in range(0, N - width + 1, width):
            var indices = offsets.unsafe_load[width=width](i).cast[DType.int64]()
            dest.unsafe_store[width=width](i, source.unsafe_gather[width=width](indices))
        for i in range(N - N % width, N):
            dest[unsafe_offset=i] = source[unsafe_offset=Int(positions[i])]
    return result^
