def sample(n: UInt32) raises -> UInt32:
    var table = Dict[UInt32, UInt32]()
    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        table[i] = i
        total += table[i]

    return total
