# Which constants can stand in static memory.
from std.builtin.globals import global_constant
struct Num(ImplicitlyCopyable, TrivialRegisterPassable):
    var a: Int32
    var b: Int64
    def __init__(out self, a: Int32, b: Int64): self.a = a; self.b = b
struct Plain(Copyable):
    var a: Int32
    var b: Array[Num, 2]
    def __init__(out self, a: Int32, b: Num): self.a = a; self.b = [b, b]
comptime plain = Plain(4, Num(1, 2))
def lent() -> Pointer[Plain, ImmStaticOrigin]: return Pointer(to=global_constant[plain]())
def main(): print("4 2 =", lent()[].a, lent()[].b[1].b)
