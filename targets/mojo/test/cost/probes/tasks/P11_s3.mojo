# tasks: the frame is on the stack until the first real wait, then it moves to the heap once
from std.time import perf_counter_ns
from std.atomic import Atomic
from std.memory import MaybeUninit, alloc, Layout
from std.memory.alloc import unsafe_alloc
comptime W = MutUnsafeAnyOrigin
comptime U = MutUnsafeUntrackedOrigin
comptime Block = Pointer[Head, U]
struct Head(Movable):
    var resume: def(Block) thin -> Bool      # True: finished, the result is in the block
    var waiter: Atomic[Int]                  # 0 nobody, 1 finished, else the address of the waiting block
    def __init__(out self, resume: def(Block) thin -> Bool): self.resume = resume; self.waiter = Atomic[Int](0)
    def __init__(out self, *, deinit move: Self): self.resume = move.resume; self.waiter = Atomic[Int](move.waiter.load[ordering=.relaxed]())
struct Task(Movable, not Deinitable):        # Task<int32>
    var block: Optional[Block]
    var value: Int32
    @inline(.always)
    def __init__(out self, value: Int32): self.block = None; self.value = value
    @inline(.always)
    def __init__(out self, block: Block): self.block = block; self.value = 0
    @inline(.always)
    def forget(deinit self): pass
struct Frame(Movable, not Deinitable):  # async function f(n) { if (n === 0) return pause ? await leaf : 1; const a = await f(n-1); return a + 1; }
    var head: Head
    var state: UInt8
    var n: Int32
    var child: Task
    var result: Int32
    @inline(.always)
    def __init__(out self, n: Int32): self.head = Head(f_resume); self.state = 0; self.n = n; self.child = Task(0); self.result = 0
    def forget(deinit self): self.child^.forget()
struct Leaf(Movable):
    var head: Head
    var result: Int32
    def __init__(out self): self.head = Head(leaf_resume); self.result = 1
def leaf_resume(b: Block) -> Bool: return True
@inline(.always)
def step(mut s: Frame, leaf: Optional[Block]) -> Bool:
    if s.state == 0:
        if s.n == 0:
            if not leaf:
                s.result = 1
                return True
            s.child.block = leaf
            s.state = 2
            return False
        s.child.block = None
        var c = f(s.n - 1, leaf)
        s.child.block = c.block; s.child.value = c.value; c^.forget()
        s.state = 1
        if s.child.block: return False
    # after the await
    if s.child.block:
        var b = s.child.block.value()
        s.child.value = b.unsafe_bitcast[Frame]()[].result if s.state == 1 else b.unsafe_bitcast[Leaf]()[].result
        if s.state == 1:
            b.unsafe_bitcast[Frame]().unsafe_deinit_pointee_with(lambda (var x: Frame): x^.forget())
            b.unsafe_bitcast[Frame]().unsafe_free()
        s.child.block = None
    s.result = s.child.value + Int32(1 if s.state == 1 else 0)
    return True
def f_resume(b: Block) -> Bool: return step(b.unsafe_bitcast[Frame]()[], None)
@inline(.never)
def f(n: Int32, leaf: Optional[Block]) -> Task:
    var s = Frame(n)
    if step(s, leaf):
        var r = s.result
        s^.forget()
        return Task(r)
    var p = unsafe_alloc[Frame](1).unsafe_origin_cast[U]()
    p.unsafe_write(s^)
    var me = p.unsafe_bitcast[Head]()
    # registers with the child; a real one handles `already finished`
    _ = p[].child.block.value()[].waiter.fetch_add(Int(me))
    return Task(me)
def finish(var b: Block):
    while True:
        if not b[].resume(b): return
        var w = b[].waiter.load()
        if w == 0: return
        b = Pointer[Head, U](unsafe_from_address=w)
@inline(.never)
def direct(n: Int32) -> Int32: return 1 if n == 0 else direct(n - 1) + 1
def main():
    var N = 5_000_000
    var t = perf_counter_ns(); var r = 0
    for _ in range(N):
        var x = f(4, None)
        r += Int(x.value); x^.forget()
    print("5 async calls that never wait", Float64(perf_counter_ns() - t) / Float64(N), "ns", r)
    t = perf_counter_ns(); r = 0
    for _ in range(N): r += Int(direct(4))
    print("5 plain calls", Float64(perf_counter_ns() - t) / Float64(N), "ns", r)
    t = perf_counter_ns(); r = 0
    for _ in range(N):
        var leaf = Leaf()
        var lb = Pointer(to=leaf).unsafe_bitcast[Head]().unsafe_origin_cast[U]()
        var x = f(4, lb)
        finish(lb)
        var b = x.block.value()
        r += Int(b.unsafe_bitcast[Frame]()[].result); x^.forget()
        b.unsafe_bitcast[Frame]().unsafe_deinit_pointee_with(lambda (var x: Frame): x^.forget())
        b.unsafe_bitcast[Frame]().unsafe_free()
        _ = leaf^
    print("5 async calls that all wait once", Float64(perf_counter_ns() - t) / Float64(N), "ns", r)
