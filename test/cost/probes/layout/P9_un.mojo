# native union with a linear payload, change in place, moving out
from std.sys import size_of, align_of
from std.os import abort
struct T(Movable, not Deinitable):
    var n: Int
    var s: String
    def __init__(out self, n: Int): self.n = n; self.s = String(n)
    def release(deinit self): print("release", self.n)
union U(Movable, not Deinitable):
    case none()
    case small(Int32)
    case text(T)
union V(Copyable, ImplicitlyCopyable):
    case a(Int32)
    case b(Int64)
    case c(UInt8)
@inline(.never)
def pass_on(var u: U) -> U: return u^
def release(var u: U):
    match pass_on(u^):
        case .text(var t): t^.release()
        case .small(var x): pass
        case .none(): pass
def change(mut u: U):
    if case .text(ref t) = u: t.n += 1
@inline(.always)
def arm_text(ref u: U) -> ref[MutUnsafeAnyOrigin] T:
    match u:
        case .text(ref t): return Pointer(to=t).unsafe_mut_cast[True]().unsafe_origin_cast[MutUnsafeAnyOrigin]()[]
        case _: abort()
def main():
    var u = U.text(T(5))
    change(u)
    arm_text(u).n += 1
    print(size_of[U](), align_of[U](), size_of[T](), size_of[V](), size_of[Optional[Int32]](), size_of[Optional[String]]())
    release(u^)
    release(U.none())
