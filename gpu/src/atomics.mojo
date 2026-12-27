from std.atomic import Atomic
from std.memory import bitcast
from tsonic_runtime.number import numeric_type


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
