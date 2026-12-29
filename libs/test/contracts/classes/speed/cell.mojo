def sample(n: UInt32) raises -> UInt32:
    var c = UInt32(0)
    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        c = i
        total += c

    return total
