from std.ffi import external_call
comptime Raw = Pointer[NoneType, MutUnsafeUntrackedOrigin]
def worker(arg: Raw) abi(.c) -> Raw:
    for _ in range(100000): arg.unsafe_bitcast[Int]()[] += 1
    return arg
def main():
    var x = 0
    var t: UInt64 = 0
    var p = Pointer(to=x).unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUnsafeUntrackedOrigin]()
    _ = external_call["pthread_create", Int32](Pointer(to=t), Int(0), worker, p)
    for _ in range(100000): p.unsafe_bitcast[Int]()[] += 1
    _ = external_call["pthread_join", Int32](t, Int(0))
    print(x > 0)
