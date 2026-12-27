# Function values of two pointers: each environment begins with what releases it, or with nothing.
from std.builtin.globals import global_constant
from std.memory.alloc import unsafe_alloc
comptime RO = ImmUnsafeAnyOrigin
comptime RW = MutUnsafeAnyOrigin
struct Loop(Movable):
    var started: Int
    def __init__(out self): self.started = 0
struct Failure(Movable, Copyable):
    var text: String
    def __init__(out self, var text: String): self.text = text^

comptime Give = def(Pointer[NoneType, RO], mut Loop) raises Failure thin -> None
struct Head(ImplicitlyCopyable):
    var give: Optional[Give]
    def __init__(out self, give: Optional[Give]): self.give = give
comptime Code = def(Pointer[Head, RO], mut Loop, Int32) raises Failure thin -> Int32
comptime nothing = Head(None)
struct Function[r: ImmOrigin](Movable, not Deinitable):
    var object: Pointer[Head, Self.r]
    var code: Code
    def __init__(out self, object: Pointer[Head, Self.r], code: Code): self.object = object; self.code = code
    @inline(.always)
    def release(deinit self, mut loop: Loop) raises Failure:
        var give = self.object[].give
        if give: give.unsafe_value()(self.object.unsafe_bitcast[NoneType]().unsafe_origin_cast[RO](), loop)
struct Env(Movable):
    var head: Head
    var k: Int32
    var name: String
    def __init__(out self, head: Head, k: Int32, var name: String): self.head = head; self.k = k; self.name = name^
    def __deinit__(deinit self): print("gone", self.name)
def code(e: Pointer[Head, RO], mut loop: Loop, n: Int32) raises Failure -> Int32:
    ref env = e.unsafe_bitcast[Env]().unsafe_mut_cast[True]().unsafe_origin_cast[RW]()[]
    env.k += n
    return env.k
def give(e: Pointer[NoneType, RO], mut loop: Loop) raises Failure:
    var p = e.unsafe_bitcast[Env]().unsafe_mut_cast[True]().unsafe_origin_cast[MutUnsafeUntrackedOrigin]()
    p.unsafe_deinit_pointee(); p.unsafe_free()
def plus(n: Int32) -> Int32: return n + 1
def plus_value(e: Pointer[Head, RO], mut loop: Loop, n: Int32) raises Failure -> Int32: return plus(n)
@inline(.never)
def twice(f: Function[RO], mut loop: Loop, n: Int32) raises Failure -> Int32:
    return f.code(f.object.unsafe_origin_cast[RO](), loop, n) + f.code(f.object.unsafe_origin_cast[RO](), loop, n)
def block(k: Int32) -> Function[RO]:
    var p = unsafe_alloc[Env](1)
    p.unsafe_write(Env(Head(Optional[Give](give)), k, String("an environment that needs a block of its own ") + String(k)))
    return Function[RO](p.unsafe_bitcast[Head]().unsafe_mut_cast[False]().unsafe_origin_cast[RO](), code)
def plain() -> Function[RO]: return Function[RO](Pointer(to=global_constant[nothing]()).unsafe_origin_cast[RO](), plus_value)
def quiet(var f: Function[RO], mut loop: Loop):
    try: f^.release(loop)
    except e: print(e.text)
def results(f: Function[RO], g: Function[RO], h: Function[RO], mut loop: Loop):
    try: print("203 23 6 =", twice(f, loop, 1), twice(g, loop, 1), twice(h, loop, 2))
    except e: print(e.text)
def main():
    var loop = Loop()
    var env = Env(Head(None), 100, "an environment in the frame that has a text")
    var f = Function[RO](Pointer(to=env).unsafe_bitcast[Head]().unsafe_mut_cast[False]().unsafe_origin_cast[RO](), code)
    var g = block(10)
    var h = plain()
    results(f, g, h, loop)
    quiet(h^, loop); quiet(g^, loop); quiet(f^, loop)
