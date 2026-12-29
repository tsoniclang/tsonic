from std.builtin.globals import global_constant
struct Row(Copyable):
    var a: String
    var b: Int32
    def __init__(out self, a: StaticString, b: Int32): self.a = String(a); self.b = b
comptime rows: Array[Row, 2] = [Row("one", 1), Row("two, a text that is longer than twenty-three bytes", 2)]
def lent() -> Pointer[Row, ImmStaticOrigin]: return Pointer(to=global_constant[rows]()[1])
def main(): print(lent()[].a, lent()[].b)
