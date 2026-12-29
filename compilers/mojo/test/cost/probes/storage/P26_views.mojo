# A class that is lent as an interface, and that as an arm of a union: nothing lies in the frame of the function that lends.
# f(a: Tile): borrow<Shape | Dot, a>
from std.builtin.globals import global_constant
comptime RO = ImmUnsafeAnyOrigin
struct Tile(Movable):
    var n: Int32
    var name: String
    def __init__(out self, n: Int32, var name: String): self.n = n; self.name = name^
struct Dot(Movable):
    var k: Int32
    def __init__(out self, k: Int32): self.k = k
struct ShapeTable(ImplicitlyCopyable, TrivialRegisterPassable):
    var area: def(Pointer[NoneType, RO]) thin -> Int32
    def __init__(out self, area: def(Pointer[NoneType, RO]) thin -> Int32): self.area = area
def tile_area(p: Pointer[NoneType, RO]) -> Int32:
    ref tile = p.unsafe_bitcast[Tile]()[]
    return tile.n + Int32(tile.name.byte_length())
comptime tile_shape = ShapeTable(tile_area)
struct ShapeLoan[r: ImmOrigin](ImplicitlyCopyable, TrivialRegisterPassable):
    var object: Pointer[NoneType, Self.r]
    var table: Pointer[ShapeTable, ImmStaticOrigin]
    def __init__(out self, object: Pointer[NoneType, Self.r], table: Pointer[ShapeTable, ImmStaticOrigin]): self.object = object; self.table = table
struct WideLoan[r: ImmOrigin](ImplicitlyCopyable, TrivialRegisterPassable):
    var first: UInt64
    var second: UInt64
    var third: UInt64
    var tag: UInt32
    def __init__(out self, first: UInt64, second: UInt64, third: UInt64, tag: UInt32): self.first = first; self.second = second; self.third = third; self.tag = tag
@inline(.always)
def word[T: AnyType, o: ImmOrigin](p: Pointer[T, o]) -> UInt64:
    var q = p
    return Pointer(to=q).unsafe_bitcast[UInt64]()[]
@inline(.never)
def shape(a: Tile) -> ShapeLoan[RO]:
    return ShapeLoan[RO](Pointer(to=a).unsafe_origin_cast[RO]().unsafe_bitcast[NoneType](), Pointer(to=global_constant[tile_shape]()))
@inline(.never)
def either(a: Tile) -> WideLoan[RO]:
    var s = shape(a)
    return WideLoan[RO](word(s.object), word(s.table), 0, 7)
@inline(.never)
def dot(d: Dot) -> WideLoan[RO]: return WideLoan[RO](word(Pointer(to=d)), 0, 0, 9)
@inline(.never)
def area(x: WideLoan[RO]) -> Int32:
    var l = x
    if l.tag == 7:
        ref s = Pointer(to=l).unsafe_bitcast[ShapeLoan[RO]]()[]
        return s.table[].area(s.object)
    return Pointer(to=l).unsafe_bitcast[Pointer[Dot, RO]]()[][].k
@inline(.never)
def noise(n: Int) -> String: return "a text that would take the block that is free now " + String(n)
def main():
    var t = Tile(4, noise(1))
    var e = either(t)                       # last mention of t
    var more = noise(22)
    var d = Dot(3)
    print("55 3 =", area(e), area(dot(d)), more.byte_length())
