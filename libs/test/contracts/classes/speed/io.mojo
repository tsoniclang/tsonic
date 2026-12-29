from std.ffi import external_call

def sample(n: UInt32) raises -> UInt32:
    var fd = Int32(1)
    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        if external_call["fcntl", Int32](fd, Int32(1)) < 0:
            raise Error("closed")
        total += UInt32(fd) * i

    return total
