from std.sys import size_of
struct A(Movable, not Deinitable):
    var n: Int
    def __init__(out self, n: Int): self.n = n
    def release(deinit self): print("release", self.n)
struct B(Movable):
    var n: Int
    def __init__(out self, n: Int): self.n = n
    def __deinit__(deinit self): print("gone", self.n)
def main() raises:
    var d = Dict[String, Int]()
    for i in range(6): d[String(i)] = i
    _ = d.pop("1"); _ = d.pop("3"); d["1"] = 11; d["0"] = 10
    for e in d.items(): print(e.key, e.value, end=" ")
    print()
    var m = Dict[String, B]()
    m["x"] = B(1); m["y"] = B(2)
    m["x"].n += 5
    for ref e in m.items(): e.value.n += 1
    print(m["x"].n, m["y"].n, size_of[Dict[String, Int]](), size_of[List[Int]](), size_of[String]())
    var o = Dict[String, A]()
    o["x"] = A(1)
    print(o["x"].n)
