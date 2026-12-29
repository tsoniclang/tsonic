def sample(n: UInt32) raises -> UInt32:
    var strong = UInt32(1)
    var weak = UInt32(1)
    var payload = UInt32(1)
    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        strong += 1
        weak += 1
        if strong == 0:
            raise Error("Retired")
        strong += 1
        total += payload * i
        strong -= 2
        weak -= 1
    if strong != 1 or weak != 1:
        raise Error("Count")
    return total
