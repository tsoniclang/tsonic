comptime RW = MutUnsafeAnyOrigin
@inline(.always)
def at[T: AnyType](mut x: Array[T, 3], i: Int) -> Pointer[T, RW] where conforms_to(T, Movable): return Pointer(to=x).unsafe_bitcast[T]().unsafe_origin_cast[RW]().unsafe_offset(i)
struct Row(Movable):
    var name: String
    var n: Int
    def __init__(out self, var name: String, n: Int): self.name = name^; self.n = n
@inline(.never)
def exchange(mut x: Array[Row, 3], i: Int, j: Int): swap(at(x, i)[], at(x, j)[])
@inline(.never)
def numbers(p: Pointer[Int, RW], q: Pointer[Int, RW]): swap(p[], q[])
def main():
    var x: Array[Row, 3] = [Row("the first text that needs a block of its own", 1), Row("the second text that needs a block of its own", 2), Row("c", 3)]
    exchange(x, 1, 1); exchange(x, 0, 2)
    print(x[0].name, "|", x[1].name, x[1].n, "|", x[2].name)
    var n = 4
    var p = Pointer(to=n).unsafe_origin_cast[RW]()
    numbers(p, p); print(n)
