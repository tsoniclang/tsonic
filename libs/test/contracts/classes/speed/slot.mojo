from std.ffi import external_call

def sample(n: UInt32) raises -> UInt32:
    var key: UInt64 = 0
    var value = UInt32(1)
    if external_call["pthread_key_create", Int32](Pointer(to=key), Int(0)) != 0:
        raise Error("key")
    if external_call["pthread_setspecific", Int32](key, Pointer(to=value)) != 0:
        _ = external_call["pthread_key_delete", Int32](key)
        raise Error("set")
    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        var p = external_call["pthread_getspecific", Pointer[UInt32, MutUntrackedOrigin]](key)
        total += p[] * i
    _ = external_call["pthread_key_delete", Int32](key)
    return total
