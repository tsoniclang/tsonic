struct A(Movable, not Deinitable):
    var n: Int
    def __init__(out self, n: Int): self.n = n
    def release(deinit self): print("release", self.n)
def drop_entry(var k: String, var a: A): a^.release()
def main() raises:
    var o = Dict[String, A]()
    var old = o.insert("x", A(1))
    print(o["x"].n)
    old^.deinit_with(lambda (var e): e^.release()) if False else None
