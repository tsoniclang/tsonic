def sample(n: UInt32) raises -> UInt32:
    var row = Array[UInt32, 3](4, 5, 1)
    var at = 2
    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        total += row[at] * i

    return total
