# A closure for a library around a function value of ours: which capture gives no warning and stays alive.
@fieldwise_init
struct Value[m: MutOrigin](Movable, not Deinitable):
    var code: def(Pointer[NoneType, MutUnsafeAnyOrigin], Int) thin -> Int
    var object: Pointer[NoneType, Self.m]
    def call(self, n: Int) -> Int:
        return self.code(self.object.unsafe_origin_cast[MutUnsafeAnyOrigin](), n)
    def bare(self) -> Bare:
        return Bare(self.code, self.object.unsafe_origin_cast[MutUnsafeUntrackedOrigin]())
    def release(deinit self):
        pass

@fieldwise_init
struct Bare(ImplicitlyCopyable, TrivialRegisterPassable):
    var code: def(Pointer[NoneType, MutUnsafeAnyOrigin], Int) thin -> Int
    var object: Pointer[NoneType, MutUnsafeUntrackedOrigin]
    def call(self, n: Int) -> Int:
        return self.code(self.object.unsafe_origin_cast[MutUnsafeAnyOrigin](), n)

@inline(.never)
def keep(value: Value[MutUnsafeAnyOrigin]):
    pass

def add(p: Pointer[NoneType, MutUnsafeAnyOrigin], n: Int) -> Int:
    ref total = p.unsafe_bitcast[Int]()[]
    total += n
    return total

def each[F: def(Int) -> None](items: List[Int], f: F):
    for item in items:
        f(item)

def main():
    var total = 0
    var value = Value[MutUnsafeAnyOrigin](add, Pointer(to=total).unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUnsafeAnyOrigin]())
    var last = 0
    var bare = value.bare()
    def step(n: Int) {mut last, var bare}:
        last = bare.call(n)
    each([1, 2, 3], step)
    keep(value)
    print(last, total)
    value^.release()
