from std.memory import ArcPointer
from std.memory.alloc import unsafe_alloc
from std.ffi import external_call

def local_owner(n: UInt32) -> Pointer[UInt32, MutUntrackedOrigin]:
    var address = unsafe_alloc[UInt32](3)
    address[0] = 1
    address[1] = 1
    address[2] = n
    return address

def shared_owner(n: UInt32) -> ArcPointer[UInt32]:
    return ArcPointer(n)

def mutex(n: UInt32) raises -> Pointer[UInt64, MutUntrackedOrigin]:
    var address = unsafe_alloc[UInt64](9)
    if external_call["pthread_mutex_init", Int32](address, Int(0)) != 0:
        address.unsafe_free()
        raise Error("init")
    address[8] = UInt64(n)
    return address

def release_mutex(address: Pointer[UInt64, MutUntrackedOrigin]):
    _ = external_call["pthread_mutex_destroy", Int32](address)
    address.unsafe_free()

def table(n: UInt32) raises -> Dict[UInt32, UInt32]:
    var result = Dict[UInt32, UInt32](capacity=1000)
    for i in range(1000):
        result[UInt32(i)] = n + UInt32(i)
    return result^
