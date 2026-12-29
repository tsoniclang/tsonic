# where does an input for reading lie, if a loan of it is returned?
comptime RO = ImmUnsafeAnyOrigin
struct Two(Movable, Copyable):
    var a: Int32
    var b: Int32
    def __init__(out self, a: Int32): self.a = a; self.b = a
struct Tag(TrivialRegisterPassable):
    var a: Int32
    def __init__(out self, a: Int32): self.a = a
@inline(.never)
def readInt(x: Int32) -> Pointer[Int32, RO]: return Pointer(to=x).unsafe_origin_cast[RO]()
@inline(.never)
def refInt(ref x: Int32) -> Pointer[Int32, RO]: return Pointer(to=x).unsafe_mut_cast[False]().unsafe_origin_cast[RO]()
@inline(.never)
def readTwo(x: Two) -> Pointer[Two, RO]: return Pointer(to=x).unsafe_origin_cast[RO]()
@inline(.never)
def readTag(x: Tag) -> Pointer[Tag, RO]: return Pointer(to=x).unsafe_origin_cast[RO]()
@inline(.never)
def readText(x: String) -> Pointer[String, RO]: return Pointer(to=x).unsafe_origin_cast[RO]()
@inline(.never)
def readAny[T: AnyType](x: T) -> Pointer[T, RO]: return Pointer(to=x).unsafe_origin_cast[RO]()
@inline(.always)
def lend[T: AnyType](x: T) -> Pointer[T, RO]: return Pointer(to=x).unsafe_origin_cast[RO]()
@inline(.always)
def lendref[T: AnyType](ref x: T) -> Pointer[T, RO]: return Pointer(to=x).unsafe_mut_cast[False]().unsafe_origin_cast[RO]()
@inline(.never)
def viaRead(x: Int32) -> Pointer[Int32, RO]: return lendref(x)
def main():
    var i: Int32 = 1; var two = Two(1); var tag = Tag(1); var s = String("x")
    var ai = Int(Pointer(to=i)); var at = Int(Pointer(to=two)); var ag = Int(Pointer(to=tag)); var az = Int(Pointer(to=s))
    print("number, x: T          same address", Int(readInt(i)) == ai)
    print("number, ref x: T      same address", Int(refInt(i)) == ai)
    print("two numbers, x: T     same address", Int(readTwo(two)) == at)
    print("trivially copyable, x: T same address", Int(readTag(tag)) == ag)
    print("text, x: T            same address", Int(readText(s)) == az)
    print("T = Int32, x: T, never inlined  same address", Int(readAny(i)) == ai)
    print("T = Tag, x: T, never inlined    same address", Int(readAny(tag)) == ag)
    print("lend(number)          same address", Int(lend(i)) == ai)
    print("lendref(number)       same address", Int(lendref(i)) == ai)
    print("lend(number) of a list element ", Int(lend([Int32(3), 4][0])) != 0)
    print("lendref inside of a function with x: T  same address", Int(viaRead(i)) == ai)
    i += 1; two.a += 1; tag.a += 1; s += "y"
