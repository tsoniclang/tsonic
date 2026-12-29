# release of deep structures with a bounded native stack: hook first, then the fields in reverse order, one after the other,
# with the first error kept. class Node { left; right; @drop() { note(id) } }
from std.memory.alloc import unsafe_alloc
from std.time import perf_counter_ns
comptime U = MutUnsafeUntrackedOrigin
comptime At = Pointer[Node, U]
struct Failure(Movable, Copyable):
    var text: String
    def __init__(out self, var text: String): self.text = text^
struct Node(Movable):
    var id: Int
    var left: Optional[At]
    var right: Optional[At]
    def __init__(out self, id: Int, left: Optional[At], right: Optional[At]): self.id = id; self.left = left; self.right = right
def make(id: Int, left: Optional[At], right: Optional[At]) -> At:
    var p = unsafe_alloc[Node](1).unsafe_origin_cast[U]()
    p.unsafe_write(Node(id, left, right))
    return p
struct Trace(Movable):
    var hash: UInt64
    var count: Int
    def __init__(out self): self.hash = 7; self.count = 0
    def note(mut self, id: Int): self.hash = self.hash * 1099511628211 + UInt64(id); self.count += 1
def hook(n: Node, mut trace: Trace, fails: Int) raises Failure:
    trace.note(n.id)
    if fails > 0 and n.id % fails == 0: raise Failure("hook " + String(n.id))
def after(id: Int, mut trace: Trace): trace.note(-id)      # work that follows a child: here the text of the node is freed
def recursive(p: At, mut trace: Trace, fails: Int, mut first: Optional[Failure]):
    try: hook(p[], trace, fails)
    except e:
        if not first: first = e^
    if p[].right: recursive(p[].right.value(), trace, fails, first)
    after(p[].id, trace)
    if p[].left: recursive(p[].left.value(), trace, fails, first)
    p.unsafe_deinit_pointee(); p.unsafe_free()
@fieldwise_init
struct Work(ImplicitlyCopyable, Movable):   # one entry: a node and the part that comes next
    var at: At
    var part: UInt8
def bounded(p: At, mut trace: Trace, fails: Int, mut first: Optional[Failure]) -> Int:
    var pending = List[Work]()
    var most = 0
    pending.append(Work(p, 0))
    while len(pending) > 0:
        most = max(most, len(pending))
        var w = pending.pop()
        if w.part == 0:
            try: hook(w.at[], trace, fails)
            except e:
                if not first: first = e^
            pending.append(Work(w.at, 1))
            if w.at[].right: pending.append(Work(w.at[].right.value(), 0))
        else:
            after(w.at[].id, trace)
            var left = w.at[].left
            w.at.unsafe_deinit_pointee(); w.at.unsafe_free()      # nothing of it is needed any more: the last part is a tail
            if left: pending.append(Work(left.value(), 0))
    return most
def full(depth: Int, mut id: Int) -> At:
    var l: Optional[At] = None
    var r: Optional[At] = None
    if depth > 0: l = full(depth - 1, id); r = full(depth - 1, id)
    id += 1
    return make(id, l, r)
def line(n: Int, right: Bool) -> At:
    var p = make(1, None, None)
    for i in range(1, n): p = make(i + 1, None, p) if right else make(i + 1, p, None)
    return p
def main():
    for fails in [0, 1000]:
        var id = 0; var a = Trace(); var b = Trace(); var ea: Optional[Failure] = None; var eb: Optional[Failure] = None
        var x = full(18, id); id = 0
        var y = full(18, id)
        var t = perf_counter_ns(); recursive(x, a, fails, ea); var ta = perf_counter_ns() - t
        t = perf_counter_ns(); var most = bounded(y, b, fails, eb); var tb = perf_counter_ns() - t
        print("tree of", id, "same order", a.hash == b.hash and a.count == b.count, "first error", ea.value().text if ea else "none", eb.value().text if eb else "none", "ns each", Float64(ta) / Float64(id), Float64(tb) / Float64(id), "longest list", most)
    for right in [False, True]:
        var c = Trace(); var e: Optional[Failure] = None
        var n = 1_000_000
        var z = line(n, right)
        var t = perf_counter_ns(); var most = bounded(z, c, 0, e)
        print("chain of a million through the", "first released field" if right else "last released field", c.count, "ns each", Float64(perf_counter_ns() - t) / Float64(n), "longest list", most)
