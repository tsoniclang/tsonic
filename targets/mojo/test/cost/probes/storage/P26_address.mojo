# Which inputs "x: T" are the place of the caller.
struct Small(Movable):
    var a: Int32
    def __init__(out self): self.a = 1
struct Copied(Copyable):
    var a: Int32
    def __init__(out self): self.a = 1
@inline(.never)
def at[T: AnyType](x: T) -> Int: return Int(Pointer(to=x))
def show[T: AnyType](name: String, x: T, here: Int): print(name, at(x) == here)
def main():
    var a = Small(); print("struct", at(a) == Int(Pointer(to=a)))
    var c = Copied(); print("struct with Copyable", at(c) == Int(Pointer(to=c)))
    var s = String("abc"); print("String", at(s) == Int(Pointer(to=s)))
    var l: List[Int32] = [1]; print("List", at(l) == Int(Pointer(to=l)))
    var r: Array[Int32, 2] = [1, 2]; print("Array[Int32, 2]", at(r) == Int(Pointer(to=r)))
    var o: Optional[String] = String("x"); print("Optional[String]", at(o) == Int(Pointer(to=o)))
    var n: Optional[Int32] = Int32(1); print("Optional[Int32]", at(n) == Int(Pointer(to=n)))
    var i: Int32 = 1; print("Int32", at(i) == Int(Pointer(to=i)))
