# Counters behind a loan for reading, on two threads' worth of calls, and whether the reader sees the change.
from std.atomic import Atomic
comptime RO = ImmUnsafeAnyOrigin
comptime RW = MutUnsafeAnyOrigin
@inline(.always)
def inside[T: AnyType](p: Pointer[T, RO]) -> Pointer[T, RW]: return p.unsafe_mut_cast[True]().unsafe_origin_cast[RW]()
struct C(Movable):
    var n: Atomic[Int32]
    var k: Int32
    def __init__(out self): self.n = Atomic[Int32](0); self.k = 7
def raise_(c: C, by: Int32): inside(Pointer(to=c.n).unsafe_origin_cast[RO]())[].store(c.n.load() + by)
@inline(.never)
def other(c: C, by: Int32): raise_(c, by)
def loop(c: C) -> Int32:
    var before = c.n.load()
    other(c, 2); raise_(c, 3)
    return c.n.load() - before
def main():
    var c = C()
    var t: Int32 = 0
    for _ in range(10): t += loop(c)
    print("50 50 =", t, c.n.load())
