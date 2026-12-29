from std.ffi import external_call

comptime Raw = Pointer[NoneType, MutUntrackedOrigin]
def job(address: Raw) abi(.c) -> Raw:
    return address

def sample(n: UInt32) raises -> UInt32:

    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        var thread = UInt64(0)
        var result = i
        var p = Pointer(to=result).unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUntrackedOrigin]()
        if external_call["pthread_create", Int32](Pointer(to=thread), Int(0), job, p) != 0:
            raise Error("start")
        if external_call["pthread_join", Int32](thread, Int(0)) != 0:
            raise Error("join")
        total += result

    return total
