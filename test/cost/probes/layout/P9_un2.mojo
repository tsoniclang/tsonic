# a tagged union made by the output: tag and storage of the size and alignment of the largest arm
from std.sys import size_of, align_of
from std.memory import MaybeUninit
struct T(Movable, not Deinitable):
    var n: Int
    var s: String
    def __init__(out self, n: Int): self.n = n; self.s = String(n)
    def release(deinit self): print("release", self.n)
comptime W = MutUnsafeAnyOrigin
# storage as the struct of the largest arm, so size and alignment come from the compiler
struct U(Movable, not Deinitable):
    var bytes: Array[UInt64, (size_of[T]() + 7) // 8]
    var tag: UInt8
    @inline(.always)
    def __init__(out self, *, tag: UInt8):
        self.bytes = Array[UInt64, (size_of[T]() + 7) // 8](uninitialized=True)
        self.tag = tag
    @inline(.always)
    def arm[A: AnyType](ref self) -> ref[W] A:
        return Pointer(to=self.bytes).unsafe_mut_cast[True]().unsafe_origin_cast[W]().unsafe_bitcast[A]()[]
    @inline(.always)
    def take[A: Movable](deinit self) -> A:
        return Pointer(to=self.bytes).unsafe_bitcast[A]().unsafe_take_pointee()
    @inline(.always)
    def forget(deinit self): pass
def text(var t: T) -> U:
    var u = U(tag=2)
    Pointer(to=u.arm[T]()).unsafe_write(t^)
    return u^
def small(n: Int32) -> U:
    var u = U(tag=1)
    Pointer(to=u.arm[Int32]()).unsafe_write(n)
    return u^
def release(var u: U):
    if u.tag == 2: u^.take[T]().release()
    else: u^.forget()
def main():
    var u = text(T(5))
    u.arm[T]().n += 1
    print(size_of[U](), align_of[U](), size_of[T]())
    release(u^)
    release(small(4))
