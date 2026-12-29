from std.time import perf_counter_ns
from std.memory import MaybeUninit
from std.memory.alloc import unsafe_alloc
comptime U = MutUnsafeUntrackedOrigin
comptime Raw = Pointer[NoneType, U]
comptime Step = def(Raw, mut Loop) thin -> None
@fieldwise_init
struct Token(ImplicitlyCopyable, Movable):
    var slot: UInt32
    var turn: UInt32
struct Place(Movable):
    var turn: UInt32
    var frame: Raw
    var step: Step
    def __init__(out self): self.turn = 0; self.frame = Raw.unsafe_dangling(); self.step = nothing
def nothing(f: Raw, mut l: Loop): pass
struct Loop(Movable):
    var places: List[Place]
    var free: List[UInt32]
    var ring: List[Token]
    var head: UInt32
    var tail: UInt32
    var me: Token
    def __init__(out self): self.places = {}; self.free = {}; self.ring = List[Token](length=1024, fill=Token(0, 0)); self.head = 0; self.tail = 0; self.me = Token(0, 0)
    @inline(.always)
    def register(mut self, frame: Raw, step: Step) -> Token:
        if len(self.free) == 0: self.places.append(Place()); self.free.append(UInt32(len(self.places) - 1))
        var s = self.free.pop()
        ref p = self.places.unsafe_get(Int(s))
        p.frame = frame; p.step = step
        return Token(s, p.turn)
    @inline(.always)
    def leave(mut self, t: Token): self.places.unsafe_get(Int(t.slot)).turn += 1; self.free.append(t.slot)
    @inline(.always)
    def wake(mut self, t: Token): self.ring.unsafe_get(Int(self.tail & 1023)) = t; self.tail += 1      # growing is left out
    @inline(.always)
    def next(mut self, frame: Raw, step: Step):       # the outcome goes to this frame of the running task, through the queue
        ref p = self.places.unsafe_get(Int(self.me.slot))
        p.frame = frame; p.step = step
        var me = self.me
        self.wake(me)
    def run(mut self):
        while self.head != self.tail:
            var t = self.ring.unsafe_get(Int(self.head & 1023)); self.head += 1
            ref p = self.places.unsafe_get(Int(t.slot))
            if p.turn == t.turn:
                var f = p.frame
                var s = p.step
                self.me = t
                s(f, self)
struct Leaf(Movable):
    var done: Bool
    var waiter: Optional[Token]
    def __init__(out self, done: Bool): self.done = done; self.waiter = None
comptime LeafAt = Pointer[Leaf, U]
struct F0(Movable):
    var leaf: LeafAt
    var outer: Raw
    var then: Step
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt, outer: Raw, then: Step): self.leaf = leaf; self.outer = outer; self.then = then; self.result = 0
def start0(f: Raw, mut loop: Loop):
    ref s = f.unsafe_bitcast[F0]()[]
    if s.leaf[].done: loop.next(f, step0)
    else:
        s.leaf[].waiter = loop.me
        ref p = loop.places.unsafe_get(Int(loop.me.slot))
        p.frame = f; p.step = step0
def step0(f: Raw, mut loop: Loop):
    ref s = f.unsafe_bitcast[F0]()[]
    s.result = 1
    loop.next(s.outer, s.then)
struct F1(Movable):
    var leaf: LeafAt
    var outer: Raw
    var then: Step
    var child: MaybeUninit[F0]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt, outer: Raw, then: Step): self.leaf = leaf; self.outer = outer; self.then = then; self.child = {}; self.result = 0
def start1(f: Raw, mut loop: Loop):
    ref s = f.unsafe_bitcast[F1]()[]
    s.child.unsafe_write(F0(s.leaf, f, step1))
    start0(Pointer(to=s.child).unsafe_bitcast[NoneType]().unsafe_origin_cast[U](), loop)
def step1(f: Raw, mut loop: Loop):
    ref s = f.unsafe_bitcast[F1]()[]
    s.result = s.child.unsafe_assume_init().result + 1
    loop.next(s.outer, s.then)
struct F2(Movable):
    var leaf: LeafAt
    var outer: Raw
    var then: Step
    var child: MaybeUninit[F1]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt, outer: Raw, then: Step): self.leaf = leaf; self.outer = outer; self.then = then; self.child = {}; self.result = 0
def start2(f: Raw, mut loop: Loop):
    ref s = f.unsafe_bitcast[F2]()[]
    s.child.unsafe_write(F1(s.leaf, f, step2))
    start1(Pointer(to=s.child).unsafe_bitcast[NoneType]().unsafe_origin_cast[U](), loop)
def step2(f: Raw, mut loop: Loop):
    ref s = f.unsafe_bitcast[F2]()[]
    s.result = s.child.unsafe_assume_init().result + 1
    loop.next(s.outer, s.then)
struct F3(Movable):
    var leaf: LeafAt
    var outer: Raw
    var then: Step
    var child: MaybeUninit[F2]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt, outer: Raw, then: Step): self.leaf = leaf; self.outer = outer; self.then = then; self.child = {}; self.result = 0
def start3(f: Raw, mut loop: Loop):
    ref s = f.unsafe_bitcast[F3]()[]
    s.child.unsafe_write(F2(s.leaf, f, step3))
    start2(Pointer(to=s.child).unsafe_bitcast[NoneType]().unsafe_origin_cast[U](), loop)
def step3(f: Raw, mut loop: Loop):
    ref s = f.unsafe_bitcast[F3]()[]
    s.result = s.child.unsafe_assume_init().result + 1
    loop.next(s.outer, s.then)
struct F4(Movable):
    var leaf: LeafAt
    var outer: Raw
    var then: Step
    var child: MaybeUninit[F3]
    var result: Int32
    @inline(.always)
    def __init__(out self, leaf: LeafAt, outer: Raw, then: Step): self.leaf = leaf; self.outer = outer; self.then = then; self.child = {}; self.result = 0
def start4(f: Raw, mut loop: Loop):
    ref s = f.unsafe_bitcast[F4]()[]
    s.child.unsafe_write(F3(s.leaf, f, step4))
    start3(Pointer(to=s.child).unsafe_bitcast[NoneType]().unsafe_origin_cast[U](), loop)
def step4(f: Raw, mut loop: Loop):
    ref s = f.unsafe_bitcast[F4]()[]
    s.result = s.child.unsafe_assume_init().result + 1
    loop.next(s.outer, s.then)
def finished(f: Raw, mut loop: Loop): pass
@inline(.never)
def once(leaf: LeafAt, mut loop: Loop, wait: Bool) -> Int32:
    var r = F4(leaf, Raw.unsafe_dangling(), finished)
    var at = Pointer(to=r).unsafe_bitcast[NoneType]().unsafe_origin_cast[U]()
    var me = loop.register(at, start4)
    loop.me = me
    start4(at, loop)
    if wait:
        leaf[].done = True
        loop.wake(leaf[].waiter.value())
    loop.run()
    loop.leave(me)
    var result = at.unsafe_bitcast[F4]()[].result
    _ = r^
    return result
def main():
    var N = 5_000_000
    var loop = Loop()
    var leaf = Leaf(True)
    var at = Pointer(to=leaf).unsafe_origin_cast[U]()
    for wait in [False, True]:
        var r = 0
        var t = perf_counter_ns()
        for _ in range(N):
            at[].done = not wait
            r += Int(once(at, loop, wait))
        print("one frame, queued, one step for each outcome,", "waits" if wait else "ready", Float64(perf_counter_ns() - t) / Float64(N), r, "steps", Float64(loop.head) / Float64(N))
    _ = leaf^