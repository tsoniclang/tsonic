# As P25_capture2, with the loop as an input of the function value: the closure captures the loop for change.
struct Loop(Movable):
    var calls: Int
    def __init__(out self): self.calls = 0

@fieldwise_init
struct Value[m: MutOrigin](Movable, not Deinitable):
    var code: def(Pointer[NoneType, MutUnsafeAnyOrigin], mut Loop, Int) thin -> Int
    var object: Pointer[NoneType, Self.m]
    def call(self, mut loop: Loop, n: Int) -> Int:
        return self.code(self.object.unsafe_origin_cast[MutUnsafeAnyOrigin](), loop, n)
    def bare(self) -> Bare:
        return Bare(self.code, self.object.unsafe_origin_cast[MutUnsafeUntrackedOrigin]())
    def release(deinit self):
        pass

@fieldwise_init
struct Bare(ImplicitlyCopyable, TrivialRegisterPassable):
    var code: def(Pointer[NoneType, MutUnsafeAnyOrigin], mut Loop, Int) thin -> Int
    var object: Pointer[NoneType, MutUnsafeUntrackedOrigin]
    def call(self, mut loop: Loop, n: Int) -> Int:
        return self.code(self.object.unsafe_origin_cast[MutUnsafeAnyOrigin](), loop, n)

@inline(.never)
def keep(value: Value[MutUnsafeAnyOrigin]):
    pass

def add(p: Pointer[NoneType, MutUnsafeAnyOrigin], mut loop: Loop, n: Int) -> Int:
    ref total = p.unsafe_bitcast[Int]()[]
    total += n
    loop.calls += 1
    return total

def each[F: def(Int) -> None](items: List[Int], f: F):
    for item in items:
        f(item)

def main():
    var total = 0
    var value = Value[MutUnsafeAnyOrigin](add, Pointer(to=total).unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUnsafeAnyOrigin]())
    var last = 0
    var loop = Loop()
    var bare = value.bare()
    def step(n: Int) {mut last, mut loop, var bare}:
        last = bare.call(loop, n)
    each([1, 2, 3], step)
    keep(value)
    print(last, total, loop.calls)
    value^.release()
