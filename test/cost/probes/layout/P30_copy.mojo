struct P(Copyable):
    var n: Int
    def __init__(out self, n: Int): self.n = n
    def __init__(out self, *, copy: Self): self.n = copy.n; print("copied")
def main():
    var p = P(1)
    var q = p
    print(q.n, p.n)
