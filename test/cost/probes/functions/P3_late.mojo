# the calculation of a place is read late, too
comptime RO = ImmUnsafeAnyOrigin
comptime RW = MutUnsafeAnyOrigin
struct Box(Movable, Copyable):
    var value: Int32
    def __init__(out self, value: Int32): self.value = value
struct Outer(Movable, Copyable):
    var inner: Box
    def __init__(out self, value: Int32): self.inner = Box(value)
@inline(.never)
def bump(mut i: Int32) -> Int32: i += 1; return i
@inline(.never)
def replace(mut o: Outer) -> Int32: o = Outer(50); return 1
@inline(.never)
def set(mut l: List[Int32]) -> Int32: l[0] = 70; return 1
@inline(.never)
def same(x: Int32) -> Pointer[Int32, RO]: return Pointer(to=x).unsafe_origin_cast[RO]()
def main():
    var a: List[Int32] = [10, 20, 30]
    var i: Int32 = 0
    print("a[i] + bump(i): required 11, nested", a[Int(i)] + bump(i))
    i = 0
    var t = a[Int(i)]
    print("  named", t + bump(i))
    var o = Outer(5)
    print("o.inner.value + replace(o): required 6, nested", o.inner.value + replace(o))
    o = Outer(5)
    var p = Pointer(to=a).unsafe_origin_cast[RW]()
    print("a[0] + set through another loan: required 11, nested", a[0] + set(p[]))
    var x: Int32 = 1
    print("same(x)[] + bump(x): required 3, nested", same(x)[] + bump(x))
    x = 1
    ref r = x
    print("a loan as a name: required 3, got", r + bump(x))
    i = 0
    var k = i
    var second = bump(i)
    print("index in a name, place later: required 11, got", a[Int(k)] + second)
