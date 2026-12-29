from std.atomic import Atomic

def sample(n: UInt32) raises -> UInt32:
    var word = Atomic[UInt32](1)
    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        total += word.fetch_add(1)

    return total
