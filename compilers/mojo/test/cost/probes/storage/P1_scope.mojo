# plain values and loans: which end does Mojo choose, and what does the wildcard hold
struct Loud(Movable):
    var n: Int
    def __init__(out self, n: Int): self.n = n
    def __deinit__(deinit self): print("gone", self.n)
struct View[o: MutOrigin](ImplicitlyCopyable):
    var at: Pointer[Loud, Self.o]
    def __init__(out self, at: Pointer[Loud, Self.o]): self.at = at
comptime W = MutUnsafeAnyOrigin
@inline(.never)
def read(v: View[W]) -> Int: return v.at[].n
def inner() -> Int:
    var x = Loud(1)
    var other = Loud(2)
    var v = View[W](Pointer(to=x).unsafe_origin_cast[W]())
    print("a")
    var r = read(v)
    print("b")
    return r
def loop():
    for i in range(2):
        var x = Loud(10 + i)
        var v = View[W](Pointer(to=x).unsafe_origin_cast[W]())
        print("c", read(v))
def swap_owner():
    var x = Loud(5)
    var v = View[W](Pointer(to=x).unsafe_origin_cast[W]())
    print("d", read(v))
    x = Loud(6)
    print("e")
def main(): print(inner()); loop(); swap_owner()
