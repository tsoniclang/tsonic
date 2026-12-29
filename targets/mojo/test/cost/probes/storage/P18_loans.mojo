# the cases of A-414 with separate origins for reading and changing
from std.memory import MaybeUninit
from std.memory.alloc import unsafe_alloc
comptime RW = MutUnsafeAnyOrigin
comptime RO = ImmUnsafeAnyOrigin
struct Failure(Movable, Copyable):
    var text: String
    def __init__(out self, var text: String): self.text = text^
# the only functions that make a loan; the base of a container is taken once
@inline(.always)
def lend[T: AnyType](ref x: T) -> Pointer[T, RO]: return Pointer(to=x).unsafe_mut_cast[False]().unsafe_origin_cast[RO]()
@inline(.always)
def lendmut[T: AnyType](mut x: T) -> Pointer[T, RW]: return Pointer(to=x).unsafe_origin_cast[RW]()
@inline(.always)
def base[T: AnyType](l: List[T]) -> Pointer[T, RO]: return l.unsafe_ptr().unsafe_origin_cast[RO]()
@inline(.always)
def basemut[T: AnyType](mut l: List[T]) -> Pointer[T, RW]: return l.unsafe_ptr().unsafe_origin_cast[RW]()
@inline(.always)
def weaken[T: AnyType](p: Pointer[T, RW]) -> Pointer[T, RO]: return p.unsafe_mut_cast[False]().unsafe_origin_cast[RO]()
# 1 swap
@inline(.never)
def exchange(mut a: Int32, mut b: Int32):
    var t = a
    a = b
    b = t
def reverse(mut l: List[Int32]):
    var at = basemut(l)
    var i = 0
    var j = len(l) - 1
    while i < j:
        exchange(at.unsafe_offset(i)[], at.unsafe_offset(j)[])
        i += 1; j -= 1
# 2 split descendants
@inline(.never)
def mix(mut a: Span[Int32, RW], mut b: Span[Int32, RW], mut c: Span[Int32, RW], mut d: Span[Int32, RW]):
    for i in range(len(a)):
        a[i] += b[i]; b[i] += c[i]; c[i] += d[i]; d[i] += a[i]
# 3 shared and shared, then a change after the loans have ended
@inline(.never)
def both(a: Int32, b: Int32, p: Pointer[Int32, RO], q: Pointer[Int32, RO]) -> Int32: return a + b + p[] + q[]
# 4 views with two possible owners; 5 last use of the source before its view
struct View[r: ImmOrigin](ImplicitlyCopyable):
    var text: Pointer[String, Self.r]
    def __init__(out self, text: Pointer[String, Self.r]): self.text = text
@inline(.never)
def pick(a: String, b: String, first: Bool) -> View[RO]: return View[RO](lend(a) if first else lend(b))
struct Env[r: ImmOrigin, m: MutOrigin]:      # a closure that reads a view and changes a counter
    var view: View[Self.r]
    var count: Pointer[Int32, Self.m]
    def __init__(out self, view: View[Self.r], count: Pointer[Int32, Self.m]): self.view = view; self.count = count
@inline(.never)
def run(mut e: Env[RO, RW]) -> Int: e.count[] += 1; return e.view.text[].byte_length()
@inline(.never)
def long(n: Int) -> String: return "a text that is long enough to need a block of its own " + String(n)
def owners(first: Bool) -> Int:
    var a = long(1)
    var b = long(22)
    var v = pick(a, b, first)               # last use of a and b
    var noise = long(333)                   # would take the freed block
    var count: Int32 = 0
    var e = Env[RO, RW](v, lendmut(count))
    var n = run(e) + run(e)
    return n + v.text[].byte_length() + Int(count) + noise.byte_length()
# 6 cleanup on error: a planned owner whose release looks at its view of an automatic value
struct Holder[r: ImmOrigin](Movable, not Deinitable):
    var view: View[Self.r]
    def __init__(out self, view: View[Self.r]): self.view = view
    def release(deinit self): print("release sees", self.view.text[])
@inline(.never)
def fail(n: Int) raises Failure -> Int:
    if n > 0: raise Failure("failed " + String(n))
    return n
def cleanup(n: Int) raises Failure -> Int:
    var source = long(4)
    var h = Holder[RO](View[RO](lend(source)))
    var r: Int
    try: r = fail(n)
    except e:
        h^.release()
        raise e^
    h^.release()
    return r
# 7 use(pairs[next()], await step()): the temporary array and the evaluated index are in the frame, the frame moves
struct Frame(Movable):
    var pairs: Array[String, 3]
    var index: UInt32
    def __init__(out self, var calls: Int): self.pairs = [long(10), long(200), long(3000)]; self.index = UInt32(calls)
@inline(.never)
def use(x: String, y: Int) -> Int: return x.byte_length() + y
@inline(.never)
def begin(mut calls: Int) -> Frame:
    calls += 1
    return Frame(calls)
def frames() -> Int:
    var calls = 0
    var f = begin(calls)                    # first part: the index is evaluated once
    var old = Int(Pointer(to=f.pairs).unsafe_bitcast[UInt8]())
    var block = unsafe_alloc[Frame](1)
    block.unsafe_write(f^)                  # moved while it waits
    var again = Pointer(to=block[].pairs.unsafe_get(Int(block[].index)))
    var r = use(again[], 5)
    if old == Int(Pointer(to=block[].pairs).unsafe_bitcast[UInt8]()): print("not moved")
    block.unsafe_deinit_pointee(); block.unsafe_free()
    return r * 10 + calls
# 8 a loan of a number that goes through functions: borrow<int32> in, borrow<int32> out
@inline(.never)
def larger(ref[RO] a: Int32, ref[RO] b: Int32) -> Pointer[Int32, RO]: return lend(a if a > b else b)
@inline(.never)
def through(ref[RO] a: Int32, ref[RO] b: Int32) -> Pointer[Int32, RO]: return larger(a, b)
@inline(.never)
def disturb(n: Int32) -> Int32: return n * 1000 + 7
def numbers() -> Bool:
    var x: Int32 = 3
    var y: Int32 = 9
    var p = through(lend(x)[], lend(y)[])
    var noise = disturb(x)
    var seen = p[]
    var place = Int(p) == Int(Pointer(to=y))
    y += 1
    return seen == 9 and place and noise == 3007
def main():
    var l = List[Int32]()
    for i in range(1001): l.append(Int32(i))
    reverse(l)
    var right = True
    for i in range(1001): right = right and l[i] == Int32(1000 - i)
    print("1 swap", right)
    var s = List[Int32](length=400, fill=1)
    var p = basemut(s)
    var a = Span[Int32, RW](unsafe_ptr=p, length=100); var b = Span[Int32, RW](unsafe_ptr=p.unsafe_offset(100), length=100)
    var c = Span[Int32, RW](unsafe_ptr=p.unsafe_offset(200), length=100); var d = Span[Int32, RW](unsafe_ptr=p.unsafe_offset(300), length=100)
    mix(a, b, c, d); mix(d, c, b, a)
    print("2 split", s[0], s[199], s[250], s[399])
    var x: Int32 = 5
    var q = lend(x)
    var sum = both(x, q[], q, lend(x))
    x += 1
    var w = lendmut(x)
    w[] += 1
    print("3 shared", sum, x, weaken(w)[])
    print("4,5 owners", owners(True), owners(False))
    for n in range(2):
        try: print("6 cleanup", cleanup(n))
        except e: print("6", e.text)
    print("7 frame", frames())
    print("8 numbers", numbers())
