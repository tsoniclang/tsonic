from std.memory.alloc import unsafe_alloc

def sample(n: UInt32) raises -> UInt32:

    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        var p = unsafe_alloc[UInt32](2)
        p[0] = 0
        p[1] = i
        total += p[1]
        p.unsafe_free()

    return total
