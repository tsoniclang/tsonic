# Mojo 1.3.0 refuses `eat(o^)`: `inside` gave a reference with the exact origin of `o`, and `v` has a wildcard and is used later.
@fieldwise_init
struct Row(Copyable):
    var x: Int32
    var name: String


@fieldwise_init
struct View[r: ImmOrigin](Movable):
    var row: Optional[Pointer[Row, Self.r]]


def inside(ref o: Optional[Row]) -> ref[o] Row:
    return Pointer(to=o.unsafe_value()).unsafe_mut_cast[origin_of(o).mut]().unsafe_origin_cast[origin_of(o)]()[]


def eat(var o: Optional[Row]) -> String:
    return o.unsafe_value().name


def main():
    var o: Optional[Row] = Row(x=3, name="abc")
    print(inside(o).x)
    var v = View[ImmUnsafeAnyOrigin](row=None)
    var s = eat(o^)
    print(s, v.row is None)
