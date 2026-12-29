from std.time import perf_counter_ns
# d: the written loop stays; a resume skips to the point after the yield by a test in the loop
struct Count:
    var state: UInt8
    var n: UInt32
    var i: UInt32
    var item: UInt32
    def __init__(out self, n: UInt32): self.state = 0; self.n = n; self.i = 0; self.item = 0
    @inline(.always)
    def step(mut self) -> Bool:
        var resume = self.state
        var i = self.i
        var n = self.n
        if resume == 0: i = 0
        elif resume == 3: return False
        while True:
            if resume != 2:
                if not (i < n): break
                if i % 3 != 0:
                    self.item = i * 2
                    self.i = i
                    self.state = 2
                    return True
            resume = 0
            i += 1
        self.state = 3
        return False
@inline(.never)
def ours(n: UInt32) -> UInt32:
    var s: UInt32 = 0
    var c = Count(n)
    while c.step(): s += c.item
    return s
@inline(.never)
def never(mut c: Count) -> Bool: return c.step()
@inline(.never)
def called(n: UInt32) -> UInt32:
    var s: UInt32 = 0
    var c = Count(n)
    while never(c): s += c.item
    return s
def main():
    var n: UInt32 = 200_000_000
    var t = perf_counter_ns(); var r = ours(n); print("written loop with skip, inlined", Float64(perf_counter_ns() - t) / Float64(n), r)
    t = perf_counter_ns(); r = called(n); print("written loop with skip, called", Float64(perf_counter_ns() - t) / Float64(n), r)
