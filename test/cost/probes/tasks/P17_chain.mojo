from std.time import perf_counter_ns
from std.memory import MaybeUninit
from std.memory.alloc import unsafe_alloc
comptime U = MutUnsafeUntrackedOrigin
comptime Raw = Pointer[NoneType, U]
@fieldwise_init
struct Token(ImplicitlyCopyable, Movable):
    var slot: UInt32
    var turn: UInt32
struct Place(Movable):
    var turn: UInt32
    var frame: Raw
    var step: def(Raw, mut Loop) thin -> None
    def __init__(out self): self.turn = 0; self.frame = Raw.unsafe_dangling(); self.step = nothing
def nothing(f: Raw, mut l: Loop): pass
struct Loop(Movable):
    var places: List[Place]
    var free: List[UInt32]
    var ready: List[Token]
    var head: Int
    var most: Int
    def __init__(out self): self.places = {}; self.free = {}; self.ready = {}; self.head = 0; self.most = 0
    def register(mut self, frame: Raw, step: def(Raw, mut Loop) thin -> None) -> Token:
        if len(self.free) == 0: self.places.append(Place()); self.free.append(UInt32(len(self.places) - 1))
        var s = self.free.pop()
        ref p = self.places.unsafe_get(Int(s))
        p.frame = frame; p.step = step
        return Token(s, p.turn)
    def leave(mut self, t: Token): self.places.unsafe_get(Int(t.slot)).turn += 1; self.free.append(t.slot)
    @inline(.always)
    def wake(mut self, t: Token): self.ready.append(t); self.most = max(self.most, len(self.ready))
    def run(mut self):
        while self.head < len(self.ready):
            var t = self.ready.unsafe_get(self.head); self.head += 1
            if self.head == len(self.ready): self.ready.clear(); self.head = 0
            ref p = self.places.unsafe_get(Int(t.slot))
            if p.turn == t.turn:
                var f = p.frame
                var s = p.step
                s(f, self)
struct Leaf(Movable):
    var done: Bool
    var waiter: Optional[Token]
    def __init__(out self, done: Bool): self.done = done; self.waiter = None
comptime LeafAt = Pointer[Leaf, U]
struct F0I(Movable):
    var state: UInt8
    var leaf: LeafAt
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.result = 0
    def step(mut self, me: Token, mut loop: Loop) -> Bool:
        if self.state == 0:
            self.state = 1
            if not self.leaf[].done:
                self.leaf[].waiter = me
                return False
        self.result = 1
        return True
struct F1I(Movable):
    var state: UInt8
    var leaf: LeafAt
    var child: MaybeUninit[F0I]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.child = {}; self.result = 0
    def step(mut self, me: Token, mut loop: Loop) -> Bool:
        if self.state == 0: self.child.unsafe_write(F0I(self.leaf)); self.state = 1
        if self.state == 1:
            if not self.child.unsafe_assume_init().step(me, loop): return False
        self.result = self.child.unsafe_assume_init().result + 1
        return True
struct F2I(Movable):
    var state: UInt8
    var leaf: LeafAt
    var child: MaybeUninit[F1I]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.child = {}; self.result = 0
    def step(mut self, me: Token, mut loop: Loop) -> Bool:
        if self.state == 0: self.child.unsafe_write(F1I(self.leaf)); self.state = 1
        if self.state == 1:
            if not self.child.unsafe_assume_init().step(me, loop): return False
        self.result = self.child.unsafe_assume_init().result + 1
        return True
struct F3I(Movable):
    var state: UInt8
    var leaf: LeafAt
    var child: MaybeUninit[F2I]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.child = {}; self.result = 0
    def step(mut self, me: Token, mut loop: Loop) -> Bool:
        if self.state == 0: self.child.unsafe_write(F2I(self.leaf)); self.state = 1
        if self.state == 1:
            if not self.child.unsafe_assume_init().step(me, loop): return False
        self.result = self.child.unsafe_assume_init().result + 1
        return True
struct F4I(Movable):
    var state: UInt8
    var leaf: LeafAt
    var child: MaybeUninit[F3I]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.child = {}; self.result = 0
    def step(mut self, me: Token, mut loop: Loop) -> Bool:
        if self.state == 0: self.child.unsafe_write(F3I(self.leaf)); self.state = 1
        if self.state == 1:
            if not self.child.unsafe_assume_init().step(me, loop): return False
        self.result = self.child.unsafe_assume_init().result + 1
        return True
struct RootI(Movable):
    var f: F4I
    var me: Token
    var done: Bool
    def __init__(out self, leaf: LeafAt): self.f = F4I(leaf); self.me = Token(0, 0); self.done = False
def rootI(f: Raw, mut loop: Loop):
    ref r = f.unsafe_bitcast[RootI]()[]
    if r.f.step(r.me, loop): r.done = True
@inline(.never)
def onceI(leaf: LeafAt, mut loop: Loop, wait: Bool) -> Int32:
    var r = RootI(leaf)
    var at = Pointer(to=r).unsafe_bitcast[NoneType]().unsafe_origin_cast[U]()
    r.me = loop.register(at, rootI)
    rootI(at, loop)
    if wait:
        leaf[].done = True
        loop.wake(leaf[].waiter.value())
    loop.run()
    loop.leave(r.me)
    return at.unsafe_bitcast[RootI]()[].f.result
struct F0Q(Movable):
    var state: UInt8
    var leaf: LeafAt
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.result = 0
    def step(mut self, me: Token, mut loop: Loop) -> Bool:
        if self.state == 0:
            self.state = 1
            if not self.leaf[].done:
                self.leaf[].waiter = me
                return False
            loop.wake(me)
            return False
        self.result = 1
        return True
struct F1Q(Movable):
    var state: UInt8
    var leaf: LeafAt
    var child: MaybeUninit[F0Q]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.child = {}; self.result = 0
    def step(mut self, me: Token, mut loop: Loop) -> Bool:
        if self.state == 0: self.child.unsafe_write(F0Q(self.leaf)); self.state = 1
        if self.state == 1:
            if not self.child.unsafe_assume_init().step(me, loop): return False
            self.state = 2
            loop.wake(me)
            return False
        self.result = self.child.unsafe_assume_init().result + 1
        return True
struct F2Q(Movable):
    var state: UInt8
    var leaf: LeafAt
    var child: MaybeUninit[F1Q]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.child = {}; self.result = 0
    def step(mut self, me: Token, mut loop: Loop) -> Bool:
        if self.state == 0: self.child.unsafe_write(F1Q(self.leaf)); self.state = 1
        if self.state == 1:
            if not self.child.unsafe_assume_init().step(me, loop): return False
            self.state = 2
            loop.wake(me)
            return False
        self.result = self.child.unsafe_assume_init().result + 1
        return True
struct F3Q(Movable):
    var state: UInt8
    var leaf: LeafAt
    var child: MaybeUninit[F2Q]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.child = {}; self.result = 0
    def step(mut self, me: Token, mut loop: Loop) -> Bool:
        if self.state == 0: self.child.unsafe_write(F2Q(self.leaf)); self.state = 1
        if self.state == 1:
            if not self.child.unsafe_assume_init().step(me, loop): return False
            self.state = 2
            loop.wake(me)
            return False
        self.result = self.child.unsafe_assume_init().result + 1
        return True
struct F4Q(Movable):
    var state: UInt8
    var leaf: LeafAt
    var child: MaybeUninit[F3Q]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt): self.state = 0; self.leaf = leaf; self.child = {}; self.result = 0
    def step(mut self, me: Token, mut loop: Loop) -> Bool:
        if self.state == 0: self.child.unsafe_write(F3Q(self.leaf)); self.state = 1
        if self.state == 1:
            if not self.child.unsafe_assume_init().step(me, loop): return False
            self.state = 2
            loop.wake(me)
            return False
        self.result = self.child.unsafe_assume_init().result + 1
        return True
struct RootQ(Movable):
    var f: F4Q
    var me: Token
    var done: Bool
    def __init__(out self, leaf: LeafAt): self.f = F4Q(leaf); self.me = Token(0, 0); self.done = False
def rootQ(f: Raw, mut loop: Loop):
    ref r = f.unsafe_bitcast[RootQ]()[]
    if r.f.step(r.me, loop): r.done = True
@inline(.never)
def onceQ(leaf: LeafAt, mut loop: Loop, wait: Bool) -> Int32:
    var r = RootQ(leaf)
    var at = Pointer(to=r).unsafe_bitcast[NoneType]().unsafe_origin_cast[U]()
    r.me = loop.register(at, rootQ)
    rootQ(at, loop)
    if wait:
        leaf[].done = True
        loop.wake(leaf[].waiter.value())
    loop.run()
    loop.leave(r.me)
    return at.unsafe_bitcast[RootQ]()[].f.result
struct T(Movable):         # f(n) = (await f(n-1)) + 1, each one a registered task in a block
    var n: Int32
    var state: UInt8
    var done: Bool
    var result: Int32
    var me: Token
    var awaiter: Optional[Token]
    var child: Optional[Pointer[T, U]]
    var leaf: LeafAt
    def __init__(out self, n: Int32, leaf: LeafAt): self.n = n; self.state = 0; self.done = False; self.result = 0; self.me = Token(0, 0); self.awaiter = None; self.child = None; self.leaf = leaf
def t_step(f: Raw, mut loop: Loop):
    ref t = f.unsafe_bitcast[T]()[]
    if t.state == 0:
        t.state = 1
        if t.n == 0:
            if not t.leaf[].done: t.leaf[].waiter = t.me
            else: loop.wake(t.me)
            return
        var c = begin(t.n - 1, t.leaf, loop)
        t.child = c
        c[].awaiter = t.me
        if c[].done: loop.wake(t.me)
        return
    if t.n == 0: t.result = 1
    else:
        var c = t.child.value()
        t.result = c[].result + 1
        end(c, loop)
    t.done = True
    if t.awaiter: loop.wake(t.awaiter.value())
def begin(n: Int32, leaf: LeafAt, mut loop: Loop) -> Pointer[T, U]:
    var p = unsafe_alloc[T](1).unsafe_origin_cast[U]()
    p.unsafe_write(T(n, leaf))
    p[].me = loop.register(p.unsafe_bitcast[NoneType](), t_step)
    t_step(p.unsafe_bitcast[NoneType](), loop)
    return p
def end(p: Pointer[T, U], mut loop: Loop): loop.leave(p[].me); p.unsafe_deinit_pointee(); p.unsafe_free()
@inline(.never)
def onceR(leaf: LeafAt, mut loop: Loop, wait: Bool) -> Int32:
    var t = begin(4, leaf, loop)
    if wait:
        leaf[].done = True
        loop.wake(leaf[].waiter.value())
    loop.run()
    var r = t[].result
    end(t, loop)
    return r
def main():
    var N = 5_000_000
    var loop = Loop()
    var leaf = Leaf(True)
    var at = Pointer(to=leaf).unsafe_origin_cast[U]()
    if True:
        var r = 0
        var t = perf_counter_ns()
        for _ in range(N):
            at[].done = True
            r += Int(onceI(at, loop, False))
        print("in one frame, at once, ready", Float64(perf_counter_ns() - t) / Float64(N), r)
    if True:
        var r = 0
        var t = perf_counter_ns()
        for _ in range(N):
            at[].done = False
            r += Int(onceI(at, loop, True))
        print("in one frame, at once, waits", Float64(perf_counter_ns() - t) / Float64(N), r)
    if True:
        var r = 0
        var t = perf_counter_ns()
        for _ in range(N):
            at[].done = True
            r += Int(onceQ(at, loop, False))
        print("in one frame, queued, ready", Float64(perf_counter_ns() - t) / Float64(N), r)
    if True:
        var r = 0
        var t = perf_counter_ns()
        for _ in range(N):
            at[].done = False
            r += Int(onceQ(at, loop, True))
        print("in one frame, queued, waits", Float64(perf_counter_ns() - t) / Float64(N), r)
    if True:
        var r = 0
        var t = perf_counter_ns()
        for _ in range(N):
            at[].done = True
            r += Int(onceR(at, loop, False))
        print("five registered tasks, queued, ready", Float64(perf_counter_ns() - t) / Float64(N), r)
    if True:
        var r = 0
        var t = perf_counter_ns()
        for _ in range(N):
            at[].done = False
            r += Int(onceR(at, loop, True))
        print("five registered tasks, queued, waits", Float64(perf_counter_ns() - t) / Float64(N), r)
    print("longest queue", loop.most, "places", len(loop.places))
    _ = leaf^
