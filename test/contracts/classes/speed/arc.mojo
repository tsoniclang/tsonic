from std.atomic import Atomic

def sample(n: UInt32) raises -> UInt32:
    var strong = Atomic[UInt32](1)
    var weak = Atomic[UInt32](1)
    var payload = UInt32(1)
    var total = UInt32(0)
    for item in range(1, Int(n) + 1):
        var i = UInt32(item)
        _ = strong.fetch_add[ordering=.relaxed](1)
        _ = weak.fetch_add[ordering=.relaxed](1)
        var old = strong.load[ordering=.relaxed]()
        while old != 0:
            if Atomic[UInt32].compare_exchange[success_ordering=.relaxed, failure_ordering=.relaxed](Pointer(to=strong.value), old, old + 1):
                break
            old = strong.load[ordering=.relaxed]()
        if old == 0:
            raise Error("Retired")
        total += payload * i
        _ = strong.fetch_add[ordering=.release](UInt32(4294967295))
        _ = weak.fetch_add[ordering=.release](UInt32(4294967295))
        _ = strong.fetch_add[ordering=.release](UInt32(4294967295))

    return total
