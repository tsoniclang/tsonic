# A constant table with texts: made once in a block that the loop of the thread keeps, and lent from there.
from std.memory.alloc import unsafe_alloc
comptime RO = ImmUnsafeAnyOrigin
comptime Block = Pointer[NoneType, MutUnsafeUntrackedOrigin]
comptime Give = def(Block) thin -> None
struct Kept(ImplicitlyCopyable):
    var at: Block
    var give: Give
    def __init__(out self, at: Block, give: Give): self.at = at; self.give = give
def give[T: Movable & Deinitable](p: Block):
    var q = p.unsafe_bitcast[T]()
    q.unsafe_deinit_pointee(); q.unsafe_free()
struct Loop(Movable):
    var constants: Array[Optional[Kept], 2]
    def __init__(out self): self.constants = Array[Optional[Kept], 2](fill=None)
    def __deinit__(deinit self):
        for k in self.constants:
            if k: k.value().give(k.value().at)
    @inline(.always)
    def constant[T: Movable & Deinitable](mut self, i: Int, make: def() thin -> T) -> Pointer[T, RO]:
        if not self.constants[i]:
            var p = unsafe_alloc[T](1)
            p.unsafe_write(make())
            self.constants[i] = Kept(p.unsafe_bitcast[NoneType]().unsafe_origin_cast[MutUnsafeUntrackedOrigin](), give[T])
        return self.constants[i].unsafe_value().at.unsafe_bitcast[T]().unsafe_mut_cast[False]().unsafe_origin_cast[RO]()
struct Row(Copyable):
    var key: String
    var n: Int32
    def __init__(out self, key: StaticString, n: Int32): self.key = String(key); self.n = n
def rows() -> Array[Row, 3]:
    print("made")
    return [Row("one", 1), Row("two, with a text that is longer than twenty-three bytes", 2), Row("three", 3)]
def list() -> List[Int32]: return [1, 2, 3]
@inline(.never)
def find(mut loop: Loop, key: String) -> Optional[Pointer[Row, RO]]:
    ref table = loop.constant(0, rows)[]
    for i in range(3):
        if table[i].key == key: return Pointer(to=table[i]).unsafe_origin_cast[RO]()
    return None
struct Held(Movable):                      # an owner of a library: Mojo releases it at the place of the plan
    var name: String
    def __init__(out self, var name: String): self.name = name^
    def __deinit__(deinit self): print("closed", self.name)
def scope():
    var file = Held("file")
    print("after the last use")
    _ = file^
def main():
    var loop = Loop()
    var a = find(loop, "two, with a text that is longer than twenty-three bytes")
    var b = find(loop, "three")
    print(a.value()[].n, b.value()[].n, find(loop, "four") is None, loop.constant(1, list)[][2])
    scope()
