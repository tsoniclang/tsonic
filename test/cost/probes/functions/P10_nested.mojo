# leaving nested loops: a flag against a repeated test; try regions and speed; failing with a typed error
from std.time import perf_counter_ns
struct Failure(Movable, Copyable):
    var kind: UInt8
    var text: String
    def __init__(out self, kind: UInt8): self.kind = kind; self.text = String()
@inline(.never)
def work(x: Int) raises Failure -> Int:
    if x & 1 == 1: raise Failure(1)
    return x
@inline(.never)
def work_any(x: Int) raises -> Int:
    if x & 1 == 1: raise Error("odd")
    return x
@inline(.never)
def fine(x: Int) raises Failure -> Int:
    if x < 0: raise Failure(1)
    return x
@inline(.never)
def fine_plain(x: Int) -> Int: return x if x >= 0 else 0
def main():
    var N = 50_000_000
    var t = perf_counter_ns(); var r = 0
    for i in range(N):
        try: r += work(i)
        except e: r += Int(e.kind)
    print("typed failure, every second", Float64(perf_counter_ns() - t) / Float64(N), r)
    t = perf_counter_ns(); r = 0
    for i in range(N):
        try: r += work_any(i)
        except e: r += 1
    print("Error, every second", Float64(perf_counter_ns() - t) / Float64(N), r)
    t = perf_counter_ns(); r = 0
    for i in range(N):
        try: r += fine(i)
        except e: r += 1
    print("typed, never fails", Float64(perf_counter_ns() - t) / Float64(N), r)
    t = perf_counter_ns(); r = 0
    for i in range(N): r += fine_plain(i)
    print("cannot fail", Float64(perf_counter_ns() - t) / Float64(N), r)
