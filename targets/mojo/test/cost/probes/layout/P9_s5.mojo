# map in insertion order: Dict of Mojo, with many removals; text keys; loop over a map with gaps
from std.time import perf_counter_ns
def main() raises:
    var keys = List[String]()
    for i in range(100_000): keys.append("key" + String(i))
    var n = len(keys)
    for round in range(2):
        var t = perf_counter_ns()
        var d = Dict[String, Int32]()
        for i in range(n): d[keys[i]] = Int32(i)
        print("insert text", Float64(perf_counter_ns() - t) / Float64(n), end="  ")
        t = perf_counter_ns(); var s = 0
        for i in range(n): s += Int(d[keys[i]])
        print("find text", Float64(perf_counter_ns() - t) / Float64(n), s, end="  ")
        t = perf_counter_ns()
        for i in range(n):
            if i % 100 != 0: _ = d.pop(keys[i])
        print("remove", Float64(perf_counter_ns() - t) / Float64(n), end="  ")
        t = perf_counter_ns(); s = 0
        for _ in range(1000):
            for e in d.items(): s += Int(e.value)
        print("loop over 1000 of 100000, per item", Float64(perf_counter_ns() - t) / Float64(1000 * len(d)), s)
        t = perf_counter_ns()
        var m = Dict[Int32, Int32]()
        for i in range(n): m[Int32(i * 7)] = Int32(i)
        print("insert int", Float64(perf_counter_ns() - t) / Float64(n), end="  ")
        t = perf_counter_ns(); s = 0
        for i in range(n): s += Int(m[Int32(i * 7)])
        print("find int", Float64(perf_counter_ns() - t) / Float64(n), s)
    # order after removing and adding again; capacity after many removals
    var o = Dict[Int32, Int32]()
    for i in range(5): o[Int32(i)] = Int32(i)
    _ = o.pop(1); o[1] = 9; o[0] = 8
    for e in o.items(): print(e.key, e.value, end="; ")
    print()
    var q = Dict[Int32, Int32]()
    var t = perf_counter_ns()
    for i in range(3_000_000):
        q[Int32(i)] = Int32(i)
        if i >= 10: _ = q.pop(Int32(i - 10))
    print("queue of 10, per step", Float64(perf_counter_ns() - t) / 3e6, len(q))
