# native union, payload that is an ordinary (Deinitable) value, and one that is not
from std.sys import size_of, align_of
struct D(Movable):
    var n: Int
    var s: String
    def __init__(out self, n: Int): self.n = n; self.s = String(n)
union U(Movable):
    case none()
    case small(Int32)
    case text(D)
@inline(.never)
def make(n: Int) -> U: return U.text(D(n))
def main():
    match make(3):
        case .text(var t): print("moved", t.s)
        case _: print("other")
    var u = make(4)
    print(size_of[U](), align_of[U](), size_of[D]())
