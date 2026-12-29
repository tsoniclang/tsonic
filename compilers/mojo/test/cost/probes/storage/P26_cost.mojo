# An input "A | B" for reading: the union by reference against its loan of two words; "int32 | null" by value against a pointer.
from std.time import perf_counter_ns
comptime RO = ImmUnsafeAnyOrigin
struct U(Movable):
    var words: Array[UInt64, 4]
    var tag: UInt32
    def __init__(out self, a: UInt64, tag: UInt32): self.words = Array[UInt64, 4](fill=a); self.tag = tag
struct L[r: ImmOrigin](ImplicitlyCopyable, TrivialRegisterPassable):
    var at: UInt64
    var tag: UInt32
    def __init__(out self, at: UInt64, tag: UInt32): self.at = at; self.tag = tag
@inline(.always)
def lend(u: U) -> L[RO]:
    var p = Pointer(to=u.words).unsafe_origin_cast[RO]()
    return L[RO](Pointer(to=p).unsafe_bitcast[UInt64]()[], u.tag)
@inline(.never)
def byref(u: U, x: UInt64) -> UInt64: return u.words[1] ^ x if u.tag == 1 else u.words[2] + x
@inline(.never)
def byloan(l: L[RO], x: UInt64) -> UInt64:
    var w = l.at
    var p = Pointer(to=w).unsafe_bitcast[Pointer[Array[UInt64, 4], RO]]()[]
    return p[][1] ^ x if l.tag == 1 else p[][2] + x
@inline(.never)
def optvalue(n: Optional[Int32], x: Int32) -> Int32: return n.value() ^ x if n else x + 1
@inline(.never)
def optpointer(n: Optional[Pointer[Int32, RO]], x: Int32) -> Int32: return n.value()[] ^ x if n else x + 1
def main():
    comptime N = 400_000_000
    var u = List[U]()
    for i in range(8): u.append(U(UInt64(i), UInt32(i % 2)))
    var n: Array[Int32, 8] = [1, 2, 3, 4, 5, 6, 7, 8]
    for _ in range(3):
        var x: UInt64 = 0
        var t0 = perf_counter_ns()
        for i in range(N): x = byref(u[i & 7], x)
        var t1 = perf_counter_ns()
        for i in range(N): x = byloan(lend(u[i & 7]), x)
        var t2 = perf_counter_ns()
        var y: Int32 = 0
        for i in range(N): y = optvalue(Optional(n[i & 7]), y)
        var t3 = perf_counter_ns()
        for i in range(N): y = optpointer(Optional(Pointer(to=n[i & 7]).unsafe_mut_cast[False]().unsafe_origin_cast[RO]()), y)
        var t4 = perf_counter_ns()
        print("union by reference", Float64(t1 - t0) / N, "by loan", Float64(t2 - t1) / N, "| number or null by value", Float64(t3 - t2) / N, "by pointer", Float64(t4 - t3) / N, x, y)
