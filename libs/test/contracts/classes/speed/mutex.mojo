from std.ffi import external_call
from std.memory.alloc import unsafe_alloc

def sample(n: UInt32) raises -> UInt32:
    var p = unsafe_alloc[UInt64](8)
    if external_call["pthread_mutex_init", Int32](p, Int(0)) != 0:
        p.unsafe_free()
        raise Error("init")
    var value = UInt32(0)
    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        _ = external_call["pthread_mutex_lock", Int32](p)
        value += 1
        total += value
        _ = external_call["pthread_mutex_unlock", Int32](p)
    _ = external_call["pthread_mutex_destroy", Int32](p)
    p.unsafe_free()
    return total
