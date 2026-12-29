# A loan for reading of a union is the union of the loans of its arms: a tag and a pointer, or the value of a number.
from std.atomic import Atomic
comptime RO = ImmUnsafeAnyOrigin
comptime RW = MutUnsafeAnyOrigin

@inline(.always)
def lend[T: AnyType](ref x: T) -> Pointer[T, RO]: return Pointer(to=x).unsafe_mut_cast[False]().unsafe_origin_cast[RO]()
# The one function that leads from reading to change.
@inline(.always)
def inside[T: AnyType](p: Pointer[T, RO]) -> Pointer[T, RW]: return p.unsafe_mut_cast[True]().unsafe_origin_cast[RW]()

struct A(Movable):
    var n: Atomic[Int32]
    var name: String
    def __init__(out self, n: Int32, var name: String):
        self.n = Atomic[Int32](n)
        self.name = name^
    def __init__(out self, *, deinit move: Self):
        self.n = Atomic[Int32](move.n.load())
        self.name = move.name^
    def __deinit__(deinit self): print("gone", self.name)

struct B(Movable):
    var text: String
    def __init__(out self, var text: String): self.text = text^

# A | B | int32: storage
struct Union_1(Movable):
    var words: Array[UInt64, 4]
    var tag: UInt32
    def __init__(out self, var a: A):
        self.words = Array[UInt64, 4](uninitialized=True); self.tag = 1
        Pointer(to=self.words).unsafe_bitcast[A]().unsafe_write(a^)
    def __init__(out self, n: Int32):
        self.words = Array[UInt64, 4](uninitialized=True); self.tag = 3
        Pointer(to=self.words).unsafe_bitcast[Int32]().unsafe_write(n)
    def __deinit__(deinit self):
        if self.tag == 1: _ = Pointer(to=self.words).unsafe_bitcast[A]().unsafe_take_pointee()

# the loan of it
struct Loan_1[r: ImmOrigin](ImplicitlyCopyable, TrivialRegisterPassable):
    var word: UInt64
    var tag: UInt32
    @inline(.always)
    def __init__(out self, word: UInt64, tag: UInt32): self.word = word; self.tag = tag

@inline(.always)
def of[T: AnyType](p: Pointer[T, RO], tag: UInt32) -> Loan_1[RO]:
    var q = p
    return Loan_1[RO](Pointer(to=q).unsafe_bitcast[UInt64]()[], tag)
@inline(.always)
def arm[T: AnyType](l: Loan_1[RO]) -> Pointer[T, RO]:
    var w = l.word
    return Pointer(to=w).unsafe_bitcast[Pointer[T, RO]]()[]
@inline(.always)
def number(l: Loan_1[RO]) -> Int32:
    var w = l.word
    return Pointer(to=w).unsafe_bitcast[Int32]()[]
@inline(.always)
def ofnumber(n: Int32) -> Loan_1[RO]:
    var w: UInt64 = 0
    Pointer(to=w).unsafe_bitcast[Int32]()[] = n
    return Loan_1[RO](w, 3)
@inline(.always)
def lend_1(u: Union_1) -> Loan_1[RO]:
    if u.tag == 1: return of(Pointer(to=u.words).unsafe_bitcast[A]().unsafe_origin_cast[RO](), 1)
    if u.tag == 3: return ofnumber(Pointer(to=u.words).unsafe_bitcast[Int32]()[])
    return Loan_1[RO](0, u.tag)

@inline(.never)
def widen(x: A) -> Loan_1[RO]: return of(lend(x), 1)          # f(x: A): borrow<A | B | int32, x>
@inline(.never)
def widennumber(x: Int32) -> Loan_1[RO]: return ofnumber(x)     # f(x: int32): borrow<A | B | int32, x>
@inline(.never)
def same(x: Loan_1[RO], y: A) -> Bool: return x.tag == 1 and arm[A](x) == lend(y)
@inline(.never)
def add(x: Loan_1[RO]):
    if x.tag == 1: _ = inside(lend(arm[A](x)[].n))[].fetch_add(5)
@inline(.never)
def show(x: Loan_1[RO]) -> String:
    if x.tag == 1: return arm[A](x)[].name.copy()
    if x.tag == 3: return String(number(x))
    return "null"
@inline(.never)
def noise(n: Int) -> String: return "a text that would take the block that is free now " + String(n)

struct Holder[r: ImmOrigin](Movable):
    var at: Loan_1[Self.r]
    def __init__(out self, at: Loan_1[Self.r]): self.at = at

def main():
    var a = A(1, "a name that is long enough to need a block")
    var held = Holder[RO](widen(a))                # last mention of a
    var more = noise(1)
    add(held.at)
    print("5+1 =", arm[A](held.at)[].n.load(), show(held.at), more.byte_length())
    var b = A(2, "the second name that needs a block of its own")
    print("same", same(widen(b), b), same(held.at, b))
    var u = Union_1(A(3, "in a union, with a text that needs a block"))
    var l = lend_1(u)                              # last mention of u
    var again = noise(2)
    print(show(l), again.byte_length())
    var i = Union_1(77)
    print(show(lend_1(i)), show(widennumber(8)), show(Loan_1[RO](0, 0)))
