from std.ffi import external_call

def sample(n: UInt32) raises -> UInt32:

    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        if external_call["usleep", Int32](UInt32(1000)) != 0:
            raise Error("wait")
        total += i

    return total
