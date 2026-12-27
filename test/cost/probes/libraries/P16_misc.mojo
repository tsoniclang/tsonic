from std.ffi import external_call
# 1 a function value given to a library that takes a closure type; 2 errors of a library; 3 two halves of a slice; 4 text rules
comptime W = MutUnsafeAnyOrigin
struct Fn[o: MutOrigin](ImplicitlyCopyable):
    var env: Pointer[NoneType, Self.o]
    var code: def(Pointer[NoneType, W], Int) thin -> Int
    def __init__(out self, env: Pointer[NoneType, Self.o], code: def(Pointer[NoneType, W], Int) thin -> Int): self.env = env; self.code = code
def library_each[F: def(Int) -> Int](n: Int, f: F) -> Int:
    var s = 0
    for i in range(n): s += f(i)
    return s
def add(env: Pointer[NoneType, W], x: Int) -> Int:
    env.unsafe_bitcast[Int]()[] += x
    return x
@fieldwise_init
struct Bad(Movable, Writable):
    var code: Int
    def write_to(self, mut w: Some[Writer]): w.write("bad ", self.code)
def lib1() raises: raise Error("from the library")
def lib2() raises Bad: raise Bad(7)
struct Failure(Movable, Copyable):
    var text: String
    def __init__(out self, var text: String): self.text = text^
def call(n: Int) raises Failure:
    if n == 1:
        try: lib1()
        except e: raise Failure(String(e))
    else:
        try: lib2()
        except e: raise Failure(String(e))
def halves(mut a: Span[Int32, W], mut b: Span[Int32, W]):
    for i in range(len(a)): a[i] += b[i]; b[i] = 0
def main():
    var total = 0
    var f = Fn[W](Pointer(to=total).unsafe_bitcast[NoneType]().unsafe_origin_cast[W](), add)
    var env = f.env.unsafe_origin_cast[MutUnsafeUntrackedOrigin]()
    var code = f.code
    def adapter(x: Int) {env, code} -> Int: return code(env.unsafe_origin_cast[W](), x)
    print("closure for a library:", library_each(5, adapter), f.env.unsafe_bitcast[Int]()[])
    for n in [1, 2]:
        try: call(n)
        except e: print(e.text)
    var l: List[Int32] = [1, 2, 3, 4]
    var p = l.unsafe_ptr().unsafe_origin_cast[W]()
    var a = Span[Int32, W](unsafe_ptr=p, length=2)
    var b = Span[Int32, W](unsafe_ptr=p.unsafe_offset(2), length=2)
    halves(a, b)
    print("halves:", l[0], l[1], l[2], l[3])
    print("lower:", String("ΑΣ").lower(), "expected ας;", String("ŉ").upper().byte_length(), "expected 3;", String("ﬃ").upper(), "expected FFI")
    print("trim:", String("\u00a0\u2003a\ufeff").strip().byte_length(), "bytes left, 1 if all white space of Unicode is removed")
    print("thread:", external_call["pthread_self", Int]() != 0)
