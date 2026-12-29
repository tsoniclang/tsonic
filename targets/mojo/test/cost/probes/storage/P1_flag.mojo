# owner that is there on some ways only: MaybeUninit and a flag
from std.memory import MaybeUninit
from std.sys import size_of
struct A(Movable, not Deinitable):
    var n: Int
    var s: String
    def __init__(out self, n: Int): self.n = n; self.s = String(n)
    def release(deinit self): print("release", self.n)
@inline(.never)
def take(var a: A): print("take", a.s); a^.release()
def f(c: Bool):
    var a = MaybeUninit[A]()
    a.unsafe_write(A(1))
    var there = True
    if c:
        there = False
        take(a.unsafe_ptr().unsafe_take_pointee())
    print("end")
    if there: a^.unsafe_assume_init().release()
    else: a^.unsafe_forget()
def main(): f(True); f(False); print(size_of[MaybeUninit[A]](), size_of[A]())
