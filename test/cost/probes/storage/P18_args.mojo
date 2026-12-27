# loans as arguments: does Mojo assume that two mut arguments differ, and does it accept a part and the whole
struct P(Movable):
    var a: Int32
    var b: Int32
    var l: List[Int32]
    def __init__(out self): self.a = 1; self.b = 2; self.l = [1, 2]
@inline(.never)
def three(mut a: Int32, mut b: Int32, mut c: List[Int32]): a += 1; b += a; c.append(b)
@inline(.never)
def same(a: P, b: P) -> Int32: return a.a + b.b
def main():
    var p = P()
    three(p.a, p.b, p.l)
    print(p.a, p.b, p.l[2], same(p, p))
    ref q = p.a
    q += 1
    print(p.b, q)
