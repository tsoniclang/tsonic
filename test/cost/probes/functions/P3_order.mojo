# when is an operand read
@inline(.never)
def bump(mut a: Int32) -> Int32:
    a += 10
    return 1
@inline(.never)
def two(x: Int32, y: Int32) -> Int32: return x * 100 + y
struct P:
    var n: Int32
    def __init__(out self): self.n = 1
@inline(.never)
def app(mut s: String) -> String:
    s += "x"
    return "!"
def main():
    var a: Int32 = 1
    print("a + bump(a): old value gives 2:", a + bump(a))
    a = 1
    print("two(a, bump(a)): old value gives 101:", two(a, bump(a)))
    a = 1
    print("(a+0) + bump(a): 2:", (a + 0) + bump(a))
    a = 1
    print("Int32(a) + bump(a): 2:", Int32(a) + bump(a))
    var p = P()
    print("p.n + bump(p.n): 2:", p.n + bump(p.n))
    a = 1
    print("a < bump(a) + 5: True if old (1<6):", a < bump(a) + 5)
    var s = String("a")
    print("s + app(s): a!:", s + app(s))
