from std.time import perf_counter_ns
from std.memory import MaybeUninit
struct Failure(Movable, Copyable):
    var text: String
    def __init__(out self, var text: String): self.text = text^
struct Leaf(Movable):
    var done: Bool
    var value: Int32
    def __init__(out self, done: Bool): self.done = done; self.value = 1
comptime LeafAt = Pointer[Leaf, MutUnsafeUntrackedOrigin]
struct F0(Movable):   # async function f0(): Task<int32> { return await leaf; }
    var state: UInt8
    var leaf: LeafAt
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.result = 0
    def step(mut self) raises Failure -> Bool:
        if not self.leaf[].done:
            self.state = 1
            return False
        self.result = self.leaf[].value
        return True
struct F1(Movable):   # async function f1(): Task<int32> { return (await f0()) + 1; }
    var state: UInt8
    var leaf: LeafAt
    var child: MaybeUninit[F0]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.child = {}; self.result = 0
    def step(mut self) raises Failure -> Bool:
        if self.state == 0: self.child.unsafe_write(F0(self.leaf))
        self.state = 1
        if not self.child.unsafe_assume_init().step(): return False
        self.result = self.child.unsafe_assume_init().result + 1
        self.state = 2
        return True
struct F2(Movable):   # async function f2(): Task<int32> { return (await f1()) + 1; }
    var state: UInt8
    var leaf: LeafAt
    var child: MaybeUninit[F1]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.child = {}; self.result = 0
    def step(mut self) raises Failure -> Bool:
        if self.state == 0: self.child.unsafe_write(F1(self.leaf))
        self.state = 1
        if not self.child.unsafe_assume_init().step(): return False
        self.result = self.child.unsafe_assume_init().result + 1
        self.state = 2
        return True
struct F3(Movable):   # async function f3(): Task<int32> { return (await f2()) + 1; }
    var state: UInt8
    var leaf: LeafAt
    var child: MaybeUninit[F2]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.child = {}; self.result = 0
    def step(mut self) raises Failure -> Bool:
        if self.state == 0: self.child.unsafe_write(F2(self.leaf))
        self.state = 1
        if not self.child.unsafe_assume_init().step(): return False
        self.result = self.child.unsafe_assume_init().result + 1
        self.state = 2
        return True
struct F4(Movable):   # async function f4(): Task<int32> { return (await f3()) + 1; }
    var state: UInt8
    var leaf: LeafAt
    var child: MaybeUninit[F3]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.child = {}; self.result = 0
    def step(mut self) raises Failure -> Bool:
        if self.state == 0: self.child.unsafe_write(F3(self.leaf))
        self.state = 1
        if not self.child.unsafe_assume_init().step(): return False
        self.result = self.child.unsafe_assume_init().result + 1
        self.state = 2
        return True
@inline(.never)
def once(leaf: LeafAt, wake: Bool) raises Failure -> Int32:
    var f = F4(leaf)
    var done = f.step()
    if wake:
        leaf[].done = True
        done = f.step()
    return f.result
@inline(.never)
def big(leaf: LeafAt) raises Failure -> F4:   # the first part runs in the call, then the frame is moved out
    var f = F4(leaf)
    _ = f.step()
    return f^
def main() raises:
    var N = 20_000_000
    var leaf = Leaf(True)
    var at = Pointer(to=leaf).unsafe_origin_cast[MutUnsafeUntrackedOrigin]()
    var r = 0
    try:
        var t = perf_counter_ns()
        for _ in range(N): r += Int(once(at, False))
        print("5 calls, never wait", Float64(perf_counter_ns() - t) / Float64(N), r)
        t = perf_counter_ns(); r = 0
        for _ in range(N):
            at[].done = False
            r += Int(once(at, True))
        print("5 calls, all wait once", Float64(perf_counter_ns() - t) / Float64(N), r)
        t = perf_counter_ns(); r = 0
        for _ in range(N):
            at[].done = False
            var f = big(at)
            at[].done = True
            _ = f.step()
            r += Int(f.result)
        print("the same, frame moved while waiting", Float64(perf_counter_ns() - t) / Float64(N), r)
    except e: print(e.text)
    _ = leaf^