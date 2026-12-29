# Lowering §37. Only a Plain field below its natural alignment needs units.
from std.memory import bitcast
from std.reflection import reflect
from std.sys import align_of, size_of
from .place import Around, Space, fillplace, placeas


struct _Shape[T: AnyType](TrivialRegisterPassable):
    @always_inline
    def __init__(out self):
        pass


comptime _Unit[n: Int] = (
    UInt8 if n == 1 else UInt16 if n == 2 else UInt32 if n == 4 else
    UInt64 if n == 8 else UInt128
)


struct Packed[T: Movable, alignment: Int, high: Int, low: Int](Copyable, Movable):
    """Storage for exactly one field. Its size includes the original tail padding."""
    comptime Unit = _Unit[Self.alignment]
    comptime extent = size_of[Self.T]()
    comptime count = Self.extent // Self.alignment
    var data: Array[Self.Unit, Self.count]

    @always_inline
    def __init__(out self, value: Self.T):
        comptime assert align_of[Self.Unit]() == Self.alignment
        comptime assert size_of[Self.Unit]() * Self.count == Self.extent
        comptime assert Self.extent == (Self.high << 32) + Self.low
        self.data = Array[Self.Unit, Self.count](fill=0)
        self.put(0, value)

    @always_inline
    def put[V: AnyType](mut self, at: Int, value: V):
        _store(placeas[Array[UInt8, Self.extent]](self.data), at, value)


# A source can have unwritten padding. Dispatch by the native field type.
# The marker carries only a type, never a reference to a projected value.
@always_inline
def _leaves[D: Int, S: Int, dtype: DType](
    mut dest: Array[UInt8, D], start: Int, source: Array[UInt8, S], offset: Int,
    shape: _Shape[Scalar[dtype]],
):
    comptime for i in range(size_of[Scalar[dtype]]()):
        dest[start + i] = source[offset + i]


@always_inline
def _leaves[D: Int, S: Int, T: AnyType, count: Int](
    mut dest: Array[UInt8, D], start: Int, source: Array[UInt8, S], offset: Int,
    shape: _Shape[Array[T, count]],
):
    for i in range(count):
        var delta = i * size_of[T]()
        _leaves(dest, start + delta, source, offset + delta, _Shape[T]())


@always_inline
def _leaves[D: Int, S: Int, T: Movable, a: Int, hi: Int, lo: Int](
    mut dest: Array[UInt8, D], start: Int, source: Array[UInt8, S], offset: Int,
    shape: _Shape[Packed[T, a, hi, lo]],
):
    _leaves(dest, start, source, offset, _Shape[T]())


@always_inline
def _leaves[D: Int, S: Int, T: AnyType](
    mut dest: Array[UInt8, D], start: Int, source: Array[UInt8, S], offset: Int,
    shape: _Shape[T],
):
    comptime layout = reflect[T]
    comptime fields = layout.field_types()
    comptime for i in range(layout.field_count()):
        comptime delta = layout.field_offset[index=i]()
        _leaves(dest, start + delta, source, offset + delta, _Shape[fields[i]]())


@always_inline
def _store[count: Int, T: AnyType](mut dest: Array[UInt8, count], at: Int, value: T):
    # Read only the declared scalar bytes of the naturally aligned input.
    ref source = placeas[Array[UInt8, size_of[T]()]](value)
    _leaves(dest, at, source, 0, _Shape[T]())


@always_inline
def _store[count: Int, dtype: DType](mut dest: Array[UInt8, count], at: Int, value: Scalar[dtype]):
    comptime width = size_of[Scalar[dtype]]()
    # Mojo does not support a direct Float16 to byte-vector bitcast on Arm.
    comptime if dtype == DType.float16:
        _store(dest, at, bitcast[DType.uint16](value))
    else:
        var bits = bitcast[DType.uint8, width](value)
        comptime for i in range(width):
            dest[at + i] = bits[i]


@always_inline
def _load[count: Int, dtype: DType](
    data: Array[UInt8, count], at: Int, shape: _Shape[Scalar[dtype]]
) -> Scalar[dtype]:
    comptime width = size_of[Scalar[dtype]]()
    comptime if dtype == DType.float16:
        return bitcast[dtype](_load(data, at, _Shape[UInt16]()))
    else:
        var bits = SIMD[DType.uint8, width](0)
        comptime for i in range(width):
            bits[i] = data[at + i]
        return bitcast[dtype, 1](bits)


@always_inline
def _load[count: Int, T: Movable](data: Array[UInt8, count], at: Int, shape: _Shape[T]) -> T:
    comptime Bytes = Array[UInt8, size_of[T]()]
    var result = Space[T]()
    var initialized = Bytes(fill=0)
    _leaves(initialized, 0, data, at, shape)
    # Space owns a naturally aligned MaybeUninit[T]. All leaves now have
    # their original bit patterns. Only the new local's padding is zeroed.
    fillplace(placeas[Bytes](result.value), initialized^)
    return result.take()


@always_inline
def packedload[S: AnyType, //, T: Movable](field: S, at: Int) -> T:
    return _load(placeas[Array[UInt8, size_of[S]()]](field), at, _Shape[T]())


@always_inline
def packedat[S: AnyType, //, T: AnyType](ref field: S, at: Int) -> ref[Around[origin_of(field).mut]] T:
    # The shared checker proves the final displacement, including all
    # variable strides. Intermediate fields never have a typed address.
    ref data = placeas[Array[UInt8, size_of[S]()]](field)
    return placeas[T](data[at])


@always_inline
def packedfield[T: AnyType, i: Int](at: Int) -> Int:
    return at + reflect[T].field_offset[index=i]()


@always_inline
def packedelement[T: AnyType](at: Int, index: Int) -> Int:
    return at + index * size_of[T]()
