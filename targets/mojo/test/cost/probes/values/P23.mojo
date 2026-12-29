# Shared and Weak: the step to zero closes upgrade before the cleanup of the value; all strong owners together hold one weak count
from std.ffi import external_call
from std.atomic import Atomic
from std.memory import MaybeUninit
from std.memory.alloc import unsafe_alloc
comptime U = MutUnsafeUntrackedOrigin
comptime Raw = Pointer[NoneType, U]
struct Counts(Movable):
    var gone: Atomic[Int]
    var revived: Atomic[Int]
    var blocks: Atomic[Int]
    def __init__(out self): self.gone = Atomic[Int](0); self.revived = Atomic[Int](0); self.blocks = Atomic[Int](0)
struct Value(Movable, not Deinitable):
    var myself: Optional[Pointer[Block, U]]       # a Weak to its own block
    var counts: Pointer[Counts, U]
    def __init__(out self, counts: Pointer[Counts, U]): self.myself = None; self.counts = counts
    def release(deinit self):             # the hook of the program: tries to upgrade, then the field `myself` ends
        if self.myself:
            var me = self.myself.value()
            if upgrade(me): _ = self.counts[].revived.fetch_add(1)
            drop_weak(me)
        _ = self.counts[].gone.fetch_add(1)
struct Block(Movable, not Deinitable):
    var strong: Atomic[Int]
    var weak: Atomic[Int]
    var value: MaybeUninit[Value]
    var counts: Pointer[Counts, U]
    def __init__(out self, var value: Value): self.strong = Atomic[Int](1); self.weak = Atomic[Int](1); self.counts = value.counts; self.value = MaybeUninit[Value](value^)
    def end(deinit self): self.value^.unsafe_forget()
def make(var value: Value) -> Pointer[Block, U]:
    var b = unsafe_alloc[Block](1).unsafe_origin_cast[U]()
    b.unsafe_write(Block(value^))
    return b
def upgrade(b: Pointer[Block, U]) -> Bool:
    var seen = b[].strong.load()
    while seen != 0:
        if b[].strong.compare_exchange(seen, seen + 1): return True
    return False
def drop_strong(b: Pointer[Block, U]):
    if b[].strong.fetch_sub(1) != 1: return
    Pointer(to=b[].value).unsafe_bitcast[Value]().unsafe_take_pointee().release()
    drop_weak(b)                          # the count that all strong owners held together
def drop_weak(b: Pointer[Block, U]):
    if b[].weak.fetch_sub(1) != 1: return
    _ = b[].counts[].blocks.fetch_add(1)
    b.unsafe_take_pointee().end()
    b.unsafe_free()
def racer(arg: Raw) abi(.c) -> Raw:
    var b = arg.unsafe_bitcast[Block]()
    for _ in range(3):
        if upgrade(b): drop_strong(b)
    drop_weak(b)
    return arg
def raw[T: AnyType](mut x: T) -> Pointer[T, U]: return Pointer(to=x).unsafe_origin_cast[U]()
def main():
    var counts = Counts()
    var c = raw(counts)
    var b = make(Value(c))
    _ = b[].weak.fetch_add(1)
    Pointer(to=b[].value).unsafe_bitcast[Value]()[].myself = b      # the last explicit Weak is inside the value
    drop_strong(b)
    print("cleanup", c[].gone.load(), "revived from inside", c[].revived.load(), "blocks freed", c[].blocks.load())
    var rounds = 20000
    for i in range(rounds):
        var x = make(Value(c))
        _ = x[].weak.fetch_add(1)
        var t: UInt64 = 0
        _ = external_call["pthread_create", Int32](Pointer(to=t), Int(0), racer, x.unsafe_bitcast[NoneType]())
        for _ in range(i % 5): _ = external_call["sched_yield", Int32]()
        drop_strong(x)
        _ = external_call["pthread_join", Int32](t, Int(0))
    print("cleanups", c[].gone.load(), "blocks freed", c[].blocks.load(), "of", rounds + 1, "revived from inside", c[].revived.load())
    _ = counts^
