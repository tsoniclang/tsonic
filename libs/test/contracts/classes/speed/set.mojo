def sample(n: UInt32) raises -> UInt32:
    var seen = Set[UInt32]()
    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        seen.add(i)
        if i in seen:
            total += i

    return total
