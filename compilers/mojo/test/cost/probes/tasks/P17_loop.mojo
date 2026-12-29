# the loop of an owner: registered tasks go on without being awaited; wakes are tokens (slot, generation)
from std.ffi import external_call
from std.atomic import Atomic
from std.memory import MaybeUninit
from std.memory.alloc import unsafe_alloc
from std.time import perf_counter_ns
comptime U = MutUnsafeUntrackedOrigin
comptime Raw = Pointer[NoneType, U]
@fieldwise_init
struct Token(ImplicitlyCopyable, Movable):
    var slot: UInt32
    var turn: UInt32
struct Counts(Movable):
    var made: Atomic[Int]
    var gone: Atomic[Int]
    def __init__(out self): self.made = Atomic[Int](0); self.gone = Atomic[Int](0)
struct Item(Movable, not Deinitable):
    var text: String
    var counts: Pointer[Counts, U]
    def __init__(out self, counts: Pointer[Counts, U]): self.text = "an item with a text that needs a block " + String(7); self.counts = counts; _ = counts[].made.fetch_add(1)
    def release(deinit self): _ = self.counts[].gone.fetch_add(1)
struct Letter(Movable, not Deinitable):
    var to: Token
    var item: Item
    def __init__(out self, to: Token, var item: Item): self.to = to; self.item = item^
    def open(deinit self) -> Item: return self.item^
struct Inbox(Movable, not Deinitable):   # one block, owned by the loop and by each producer
    var lock: Pointer[UInt64, U]
    var bell: Pointer[UInt64, U]
    var letters: List[Letter]
    var closed: Bool
    var owners: Atomic[Int]
    def __init__(out self):
        self.lock = unsafe_alloc[UInt64](16); self.bell = self.lock.unsafe_offset(8); self.letters = {}; self.closed = False; self.owners = Atomic[Int](1)
        for i in range(16): self.lock.unsafe_offset(i)[] = 0
    def forget(deinit self): self.lock.unsafe_free(); self.letters^.deinit_with(lambda (var l: Letter): l^.open().release())
comptime InboxAt = Pointer[Inbox, U]
def enter(b: InboxAt): _ = external_call["pthread_mutex_lock", Int32](b[].lock)
def exit(b: InboxAt): _ = external_call["pthread_mutex_unlock", Int32](b[].lock)
def leave(b: InboxAt):
    if b[].owners.fetch_sub(1) == 1:
        b.unsafe_take_pointee().forget()
        b.unsafe_free()
def post(b: InboxAt, to: Token, var item: Item):   # on any thread
    enter(b)
    if b[].closed:
        exit(b)
        item^.release()                            # still the producer's own, so it was allowed to cross
        return
    b[].letters.append(Letter(to, item^))
    _ = external_call["pthread_cond_signal", Int32](b[].bell)
    exit(b)
struct Place(Movable):       # one registered task
    var turn: UInt32
    var live: Bool
    var frame: Raw
    var step: def(Raw, mut Loop) thin -> None
    var arrive: def(Raw, var Item) thin -> None
    def __init__(out self): self.turn = 0; self.live = False; self.frame = Raw.unsafe_dangling(); self.step = no_step; self.arrive = no_item
def no_step(f: Raw, mut l: Loop): pass
def no_item(f: Raw, var i: Item): i^.release()
struct Loop(Movable, not Deinitable):
    var places: List[Place]
    var free: List[UInt32]
    var ready: List[Token]
    var head: Int
    var inbox: InboxAt
    var skipped: Int
    def __init__(out self): self.places = {}; self.free = {}; self.ready = {}; self.head = 0; self.skipped = 0; self.inbox = unsafe_alloc[Inbox](1); self.inbox.unsafe_write(Inbox())
    def register(mut self, frame: Raw, step: def(Raw, mut Loop) thin -> None, arrive: def(Raw, var Item) thin -> None) -> Token:
        if len(self.free) == 0: self.places.append(Place()); self.free.append(UInt32(len(self.places) - 1))
        var s = self.free.pop()
        ref p = self.places[Int(s)]
        p.live = True; p.frame = frame; p.step = step; p.arrive = arrive
        return Token(s, p.turn)
    def leave(mut self, t: Token):       # finished or closed: every old token becomes stale
        ref p = self.places[Int(t.slot)]
        p.turn += 1; p.live = False; self.free.append(t.slot)
    def wake(mut self, t: Token): self.ready.append(t)
    def valid(self, t: Token) -> Bool: return self.places[Int(t.slot)].live and self.places[Int(t.slot)].turn == t.turn
    def collect(mut self, wait: Bool):
        enter(self.inbox)
        while wait and len(self.inbox[].letters) == 0: _ = external_call["pthread_cond_wait", Int32](self.inbox[].bell, self.inbox[].lock)
        var all = List[Letter]()
        swap(all, self.inbox[].letters)
        exit(self.inbox)
        while len(all) > 0:
            var l = all.pop(0)
            var t = l.to
            var item = l^.open()
            if self.valid(t):
                self.places[Int(t.slot)].arrive(self.places[Int(t.slot)].frame, item^)
                self.wake(t)
            else:
                self.skipped += 1
                item^.release()          # a late item: released on the thread of the owner
        all^.deinit_with(lambda (var l: Letter): l^.open().release())
    def turn_once(mut self) -> Bool:
        if self.head == len(self.ready): self.ready.clear(); self.head = 0; return False
        var t = self.ready[self.head]; self.head += 1
        if self.valid(t): self.places[Int(t.slot)].step(self.places[Int(t.slot)].frame, self)
        else: self.skipped += 1
        return True
    def finish(deinit self):
        enter(self.inbox)
        self.inbox[].closed = True
        exit(self.inbox)
        leave(self.inbox)
# ---- A-413, point 3
struct Event(Movable):
    var on: Bool
    var waiter: Optional[Token]
    def __init__(out self): self.on = False; self.waiter = None
struct A(Movable, not Deinitable):    # async function a(): Task<void> { await timer(); event.signal(); }
    var state: UInt8
    var got: MaybeUninit[Item]
    var event: Pointer[Event, U]
    var done: Bool
    def __init__(out self, event: Pointer[Event, U]): self.state = 1; self.got = {}; self.event = event; self.done = False
    def forget(deinit self): self.got^.unsafe_forget()
def a_arrive(f: Raw, var item: Item): f.unsafe_bitcast[A]()[].got.unsafe_write(item^)
def a_step(f: Raw, mut loop: Loop):
    ref s = f.unsafe_bitcast[A]()[]
    Pointer(to=s.got).unsafe_bitcast[Item]().unsafe_take_pointee().release()
    print("A signals")
    s.event[].on = True
    if s.event[].waiter: loop.wake(s.event[].waiter.value())
    s.done = True
struct B(Movable):    # async function b(): Task<void> { await event; }
    var event: Pointer[Event, U]
    var awaiter: Token
    var done: Bool
    def __init__(out self, event: Pointer[Event, U], awaiter: Token): self.event = event; self.awaiter = awaiter; self.done = False
def b_step(f: Raw, mut loop: Loop):
    ref s = f.unsafe_bitcast[B]()[]
    if s.event[].on: print("B goes on"); s.done = True; loop.wake(s.awaiter)
struct M(Movable):
    var turns: Int
    def __init__(out self): self.turns = 0
def m_step(f: Raw, mut loop: Loop): f.unsafe_bitcast[M]()[].turns += 1
struct Order(Movable):
    var inbox: InboxAt
    var to: Token
    var counts: Pointer[Counts, U]
    var delay: Int
    def __init__(out self, inbox: InboxAt, to: Token, counts: Pointer[Counts, U], delay: Int): self.inbox = inbox; self.to = to; self.counts = counts; self.delay = delay
def producer(arg: Raw) abi(.c) -> Raw:
    var o = arg.unsafe_bitcast[Order]()
    if o[].delay >= 1000: _ = external_call["usleep", Int32](Int32(o[].delay))
    else:
        for _ in range(o[].delay): _ = external_call["sched_yield", Int32]()
    post(o[].inbox, o[].to, Item(o[].counts))
    leave(o[].inbox)
    return arg
def start(o: Pointer[Order, U]) -> UInt64:
    _ = o[].inbox[].owners.fetch_add(1)
    var thread: UInt64 = 0
    _ = external_call["pthread_create", Int32](Pointer(to=thread), Int(0), producer, o.unsafe_bitcast[NoneType]())
    return thread
def raw[T: AnyType](mut x: T) -> Raw: return Pointer(to=x).unsafe_bitcast[NoneType]().unsafe_origin_cast[U]()
def progress(counts: Pointer[Counts, U]):
    var loop = Loop()
    var event = Event(); var main = M()
    var root = loop.register(raw(main), m_step, no_item)
    var a = A(raw(event).unsafe_bitcast[Event]())
    var ta = loop.register(raw(a), a_step, a_arrive)
    var order = Order(loop.inbox, ta, counts, 2000)
    var thread = start(raw(order).unsafe_bitcast[Order]())
    var b = B(raw(event).unsafe_bitcast[Event](), root)
    var tb = loop.register(raw(b), b_step, no_item)
    event.waiter = tb
    while not b.done or main.turns == 0:              # main awaits B only
        if not loop.turn_once(): loop.collect(True)
    print("main goes on after B; A done:", a.done)
    _ = external_call["pthread_join", Int32](thread, Int(0))
    loop.leave(ta); loop.leave(tb); loop.leave(root)
    loop^.finish()
    a^.forget(); _ = b^; _ = event^; _ = main^; _ = order^
struct W(Movable, not Deinitable):   # a task that waits for one item
    var got: MaybeUninit[Item]
    var full: Bool
    var steps: Int
    def __init__(out self): self.got = {}; self.full = False; self.steps = 0
    def close(deinit self) -> Int:
        if self.full: self.got^.unsafe_assume_init().release()
        else: self.got^.unsafe_forget()
        return self.steps
def w_arrive(f: Raw, var item: Item): f.unsafe_bitcast[W]()[].got.unsafe_write(item^); f.unsafe_bitcast[W]()[].full = True
def w_step(f: Raw, mut loop: Loop): f.unsafe_bitcast[W]()[].steps += 1
def race(counts: Pointer[Counts, U], rounds: Int):
    var taken = 0; var late = 0; var queued = 0; var shut = 0
    for i in range(rounds):
        var loop = Loop()
        var w = W()
        var t = loop.register(raw(w), w_step, w_arrive)
        var order = Order(loop.inbox, t, counts, i % 7)
        var thread = start(raw(order).unsafe_bitcast[Order]())
        for _ in range((i * 5) % 11): _ = external_call["sched_yield", Int32]()
        loop.collect(False)                           # the item may have arrived; then a wake is in the queue
        var arrived = w.full
        if i % 3 != 0:
            while loop.turn_once(): pass
        loop.leave(t)                                 # close, with or without a queued wake
        var other = W()
        var t2 = loop.register(raw(other), w_step, w_arrive)   # the same slot is used again
        if i % 2 == 0: _ = external_call["pthread_join", Int32](thread, Int(0))
        loop.collect(False)
        while loop.turn_once(): pass
        if w^.close() > 0: taken += 1
        elif arrived: queued += 1
        elif loop.skipped > 0: late += 1
        else: shut += 1
        loop.leave(t2)
        if other^.close() != 0: print("wrong task was woken")
        loop^.finish()
        if i % 2 == 1: _ = external_call["pthread_join", Int32](thread, Int(0))
        _ = order^
    print("taken", taken, "closed with a queued wake", queued, "late item", late, "loop was gone", shut, "of", rounds)
def main():
    var counts = Counts()
    var at = raw(counts).unsafe_bitcast[Counts]()
    progress(at)
    race(at, 20000)
    print("items made", at[].made.load(), "released", at[].gone.load())
    _ = counts^
