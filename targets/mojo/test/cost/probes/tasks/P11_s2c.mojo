# generator: state machine in blocks against an iterator by hand and a plain loop
from std.time import perf_counter_ns
struct Count:  # function* count(n) { for (let i = 0; i < n; i += 1) if (i % 3 !== 0) yield i * 2; }
    var state: UInt8
    var n: UInt32
    var i: UInt32
    var item: UInt32
    def __init__(out self, n: UInt32): self.state = 0; self.n = n; self.i = 0; self.item = 0
    @inline(.always)
    def step(mut self) -> Bool:
        var state = self.state
        var i = self.i
        var n = self.n
        while True:
            if state == 0:
                i = 0
                state = 1
            elif state == 1:
                if i < n:
                    if i % 3 != 0:
                        self.item = i * 2
                        self.i = i
                        self.state = 2
                        return True
                    state = 2
                else:
                    self.state = 3
                    return False
            elif state == 2:
                i += 1
                state = 1
            else: return False
struct Hand(Iterator, Movable):
    comptime Element = UInt32
    var i: UInt32
    var n: UInt32
    def __init__(out self, n: UInt32): self.i = 0; self.n = n
    def __next__(mut self) raises StopIteration -> UInt32:
        while self.i < self.n:
            var i = self.i
            self.i += 1
            if i % 3 != 0: return i * 2
        raise StopIteration()
@inline(.never)
def ours(n: UInt32) -> UInt32:
    var s: UInt32 = 0
    var c = Count(n)
    while c.step(): s += c.item
    return s
@inline(.never)
def hand(n: UInt32) -> UInt32:
    var s: UInt32 = 0
    var c = Hand(n)
    while True:
        try: s += c.__next__()
        except: break
    return s
@inline(.never)
def plain(n: UInt32) -> UInt32:
    var s: UInt32 = 0
    for i in range(n):
        if i % 3 != 0: s += i * 2
    return s
def main():
    var n: UInt32 = 200_000_000
    var t = perf_counter_ns(); var r = ours(n); print("state machine", Float64(perf_counter_ns() - t) / Float64(n), r)
    t = perf_counter_ns(); r = hand(n); print("iterator by hand", Float64(perf_counter_ns() - t) / Float64(n), r)
    t = perf_counter_ns(); r = plain(n); print("plain loop", Float64(perf_counter_ns() - t) / Float64(n), r)
