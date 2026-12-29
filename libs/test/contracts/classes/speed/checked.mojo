def sample(n: UInt32) raises -> UInt32:

    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        if i > UInt32(4294967295) - total:
            raise Error("Overflow")
        total += i

    return total
