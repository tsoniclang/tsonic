from std.ffi import external_call
from std.atomic import Atomic
comptime Any = Pointer[NoneType, MutUnsafeAnyOrigin]
def body(arg: Any) abi(.c) -> Any:
    for _ in range(100000): _ = arg.unsafe_bitcast[Atomic[Int64]]()[].fetch_add(1)
    return arg
def main():
    var a = Atomic[Int64](0)
    var ids: List[UInt64] = [0, 0, 0, 0]
    var p = Pointer(to=a).unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUnsafeAnyOrigin]()
    for i in range(4): _ = external_call["pthread_create", Int32](Pointer(to=ids[i]), Int(0), body, p)
    for i in range(4): _ = external_call["pthread_join", Int32](ids[i], Int(0))
    print("400000 =", a.load())
