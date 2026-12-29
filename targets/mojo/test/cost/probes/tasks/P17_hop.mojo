from std.time import perf_counter_ns
@fieldwise_init
struct Token(ImplicitlyCopyable, Movable):
    var slot: UInt32
    var turn: UInt32
@inline(.never)
def byList(mut l: List[Token], n: Int) -> Int:
    var r = 0
    for i in range(n):
        l.append(Token(UInt32(i), 1))
        r += Int(l.unsafe_get(0).slot)
        l.clear()
    return r
@inline(.never)
def byRing(mut l: List[Token], n: Int) -> Int:
    var r = 0
    var head: UInt32 = 0
    var tail: UInt32 = 0
    for i in range(n):
        l.unsafe_get(Int(tail & 1023)) = Token(UInt32(i), 1); tail += 1
        r += Int(l.unsafe_get(Int(head & 1023)).slot); head += 1
    return r
def main():
    var n = 100_000_000
    var a = List[Token](); var b = List[Token](length=1024, fill=Token(0, 0))
    var t = perf_counter_ns(); var r = byList(a, n); print("list", Float64(perf_counter_ns() - t) / Float64(n), r)
    t = perf_counter_ns(); r = byRing(b, n); print("ring", Float64(perf_counter_ns() - t) / Float64(n), r)
