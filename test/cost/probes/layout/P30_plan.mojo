struct P(Copyable, not Deinitable):
    var n: Int
    def __init__(out self, n: Int): self.n = n
    def __init__(out self, *, copy: Self): self.n = copy.n; print("copied")
    def release(deinit self): print("release", self.n)
def twice[T: Copyable & Deinitable](x: T) -> T: return x.copy()
def main():
    var p = P(1)
    var q = p.copy()
    q^.release(); p^.release()
