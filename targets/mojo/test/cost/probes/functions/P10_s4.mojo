# counts of Shared, atomic and plain; ArcPointer; a text that is copied
from std.time import perf_counter_ns
from std.atomic import Atomic
from std.memory import ArcPointer
@inline(.never)
def atomics(p: Pointer[Atomic[Int64], MutUnsafeAnyOrigin], n: Int):
    for _ in range(n):
        _ = p[].fetch_add[ordering=.relaxed](1); _ = p[].fetch_sub[ordering=.acquire_release](1)
@inline(.never)
def plain(p: Pointer[Int64, MutUnsafeAnyOrigin], n: Int):
    for _ in range(n):
        p[] += 1
        touch(p)
        p[] -= 1
@inline(.never)
def touch(p: Pointer[Int64, MutUnsafeAnyOrigin]): p[] ^= 0
@inline(.never)
def arcs(p: ArcPointer[Int64], n: Int) -> Int:
    var r = 0
    for _ in range(n):
        var q = p
        r += touch2(q)
    return r
@inline(.never)
def touch2(p: ArcPointer[Int64]) -> Int: return 1
@inline(.never)
def texts(s: String, n: Int) -> Int:
    var r = 0
    for _ in range(n):
        var t = s
        r += touch3(t)
    return r
@inline(.never)
def touch3(s: String) -> Int: return s.byte_length()
def main():
    var N = 100_000_000
    var a = Atomic[Int64](1); var b: Int64 = 1
    var t = perf_counter_ns(); atomics(Pointer(to=a).unsafe_origin_cast[MutUnsafeAnyOrigin](), N); print("atomic up and down", Float64(perf_counter_ns() - t) / Float64(N))
    t = perf_counter_ns(); plain(Pointer(to=b).unsafe_origin_cast[MutUnsafeAnyOrigin](), N); print("plain up and down with a call", Float64(perf_counter_ns() - t) / Float64(N))
    var p = ArcPointer[Int64](3)
    t = perf_counter_ns(); var r = arcs(p, N); print("ArcPointer copy and drop with a call", Float64(perf_counter_ns() - t) / Float64(N), r)
    var s = String("a text that is longer than the small form of a string"); s += "!"
    t = perf_counter_ns(); r = texts(s, N); print("String copy and drop with a call", Float64(perf_counter_ns() - t) / Float64(N), r)
    var l = String("a constant text that is longer than the small form")
    t = perf_counter_ns(); r = texts(l, N); print("String of a literal, copy and drop", Float64(perf_counter_ns() - t) / Float64(N), r)
