# interface value: object pointer and a static table of code pointers
from std.builtin.globals import global_constant
comptime Any = Pointer[NoneType, MutUnsafeAnyOrigin]
struct ShapeTable(ImplicitlyCopyable, TrivialRegisterPassable):
    var area: def(Any) thin -> Int
    var grow: def(Any, Int) thin -> None
    def __init__(out self, area: def(Any) thin -> Int, grow: def(Any, Int) thin -> None): self.area = area; self.grow = grow
struct Square:
    var n: Int
    def __init__(out self, n: Int): self.n = n
def square_area(p: Any) -> Int: return p.unsafe_bitcast[Square]()[].n * p.unsafe_bitcast[Square]()[].n
def square_grow(p: Any, k: Int): p.unsafe_bitcast[Square]()[].n += k
comptime square_table = ShapeTable(square_area, square_grow)
struct Shape[o: MutOrigin](ImplicitlyCopyable, TrivialRegisterPassable):
    var object: Pointer[NoneType, Self.o]
    var table: Pointer[ShapeTable, ImmStaticOrigin]
    def __init__(out self, object: Pointer[NoneType, Self.o], table: Pointer[ShapeTable, ImmStaticOrigin]): self.object = object; self.table = table
@inline(.never)
def use(s: Shape[MutUnsafeAnyOrigin]) -> Int:
    s.table[].grow(s.object, 1)
    return s.table[].area(s.object)
def main():
    var q = Square(3)
    var s = Shape[MutUnsafeAnyOrigin](Pointer(to=q).unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUnsafeAnyOrigin](), Pointer(to=global_constant[square_table]()))
    print("16 =", use(s))
