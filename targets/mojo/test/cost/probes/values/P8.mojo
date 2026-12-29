# element access: wildcard origin against the origins of Mojo and against Span; function values
from std.time import perf_counter_ns
comptime W = MutUnsafeAnyOrigin
comptime Any = Pointer[NoneType, W]
@inline(.always)
def at[T: AnyType](ref l: List[T], i: UInt32) -> ref[W] T:
    return l.unsafe_ptr().unsafe_mut_cast[True]().unsafe_origin_cast[W]().unsafe_offset(Int(i))[]
@inline(.never)
def sum_ours(l: List[Int32]) raises -> Int32:
    var s: Int32 = 0
    var n = UInt32(len(l))
    var i: UInt32 = 0
    while i < n:
        s += at(l, i)
        i += 1
    return s
@inline(.never)
def sum_checked(l: List[Int32]) raises -> Int32:
    var s: Int32 = 0
    var i: UInt32 = 0
    while i < UInt32(len(l)):
        if i >= UInt32(len(l)): raise Error("index")
        s += at(l, i)
        i += 1
    return s
@inline(.never)
def sum_hand(l: List[Int32]) -> Int32:
    var s: Int32 = 0
    for x in l: s += x
    return s
@inline(.never)
def add_ours(mut a: List[Int32], b: List[Int32]) raises:
    var i: UInt32 = 0
    var n = UInt32(len(a))
    if n != UInt32(len(b)): raise Error("length")
    while i < n:
        at(a, i) += at(b, i)
        i += 1
@inline(.never)
def add_hand(mut a: List[Int32], b: List[Int32]):
    for i in range(len(a)): a.unsafe_get(i) += b.unsafe_get(i)
# function value as {environment, code}
struct Fn[o: MutOrigin](ImplicitlyCopyable, TrivialRegisterPassable):
    var env: Pointer[NoneType, Self.o]
    var code: def(Any, Int32) thin -> Int32
    def __init__(out self, env: Pointer[NoneType, Self.o], code: def(Any, Int32) thin -> Int32): self.env = env; self.code = code
struct Env[o: MutOrigin]:
    var total: Pointer[Int32, Self.o]
    def __init__(out self, total: Pointer[Int32, Self.o]): self.total = total
def arrow(env: Any, x: Int32) -> Int32:
    var e = env.unsafe_bitcast[Env[W]]()
    e[].total[] += x
    return e[].total[]
@inline(.never)
def apply(n: Int32, f: Fn[W]) -> Int32:
    var r: Int32 = 0
    for i in range(n): r = f.code(f.env, i)
    return r
def apply_inline(n: Int32, f: Fn[W]) -> Int32:
    var r: Int32 = 0
    for i in range(n): r = f.code(f.env, i)
    return r
@inline(.never)
def apply_hand[F: def(Int32) -> Int32](n: Int32, f: F) -> Int32:
    var r: Int32 = 0
    for i in range(n): r = f(i)
    return r
def show(name: String, start: Int, n: Int, r: Int32): print(name, Float64(perf_counter_ns() - start) / Float64(n), "ns", r)
def main() raises:
    var n = 100_000
    var a = List[Int32](length=n, fill=1)
    var b = List[Int32](length=n, fill=2)
    var k = 10000
    var r: Int32 = 0
    var t = perf_counter_ns()
    for _ in range(k): r += sum_ours(a)
    show("sum ours", t, n * k, r)
    t = perf_counter_ns(); r = 0
    for _ in range(k): r += sum_checked(a)
    show("sum with check in place", t, n * k, r)
    t = perf_counter_ns(); r = 0
    for _ in range(k): r += sum_hand(a)
    show("sum by hand", t, n * k, r)
    t = perf_counter_ns()
    for _ in range(k): add_ours(a, b)
    show("a[i] += b[i] ours", t, n * k, a[5])
    t = perf_counter_ns()
    for _ in range(k): add_hand(a, b)
    show("a[i] += b[i] by hand", t, n * k, a[5])
    var total: Int32 = 0
    var env = Env[W](Pointer(to=total).unsafe_origin_cast[W]())
    var f = Fn[W](Pointer(to=env).unsafe_bitcast[NoneType]().unsafe_origin_cast[W](), arrow)
    t = perf_counter_ns(); r = apply(100_000_000, f)
    show("function value, unknown", t, 100_000_000, r)
    t = perf_counter_ns(); r = apply_inline(100_000_000, f)
    show("function value, callee inlined", t, 100_000_000, r)
    var u: Int32 = 0
    def g(x: Int32) {mut u} -> Int32:
        u += x
        return u
    t = perf_counter_ns(); r = apply_hand(100_000_000, g)
    show("closure of Mojo as parameter", t, 100_000_000, r)
