def sample(n: UInt32) raises -> UInt32:
    var pending: Optional[UInt32] = None
    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        if pending:
            raise Error("Full")
        pending = i
        total += pending.value()
        pending = None

    return total
