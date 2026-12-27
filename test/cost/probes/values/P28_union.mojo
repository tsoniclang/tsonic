from std.builtin.globals import global_constant
struct U(Copyable):
    var words: Array[UInt64, 1]
    var tag: UInt32
    def __init__(out self, n: Int32):
        self.words = Array[UInt64, 1](fill=0); self.tag = 1
        Pointer(to=self.words).unsafe_bitcast[Int32]()[] = n
comptime us: Array[U, 2] = [U(5), U(-6)]
def main():
    ref u = global_constant[us]()[1]
    print(u.tag, Pointer(to=u.words).unsafe_bitcast[Int32]()[])
