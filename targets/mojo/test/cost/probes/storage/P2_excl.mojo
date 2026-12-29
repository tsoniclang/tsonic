@inline(.never)
def two(mut a: Int32, mut b: Int32): a += 1; b += 2
@inline(.always)
def at(ref l: List[Int32], i: Int) -> ref[MutUnsafeAnyOrigin] Int32:
    return l.unsafe_ptr().unsafe_mut_cast[True]().unsafe_origin_cast[MutUnsafeAnyOrigin]().unsafe_offset(i)[]
struct P:
    var a: Int32
    var b: Int32
    def __init__(out self): self.a = 1; self.b = 1
def main():
    var l: List[Int32] = [1, 2, 3]
    two(at(l, 0), at(l, 1))
    print(l[0], l[1])
    var p = P()
    two(p.a, p.b)
    print(p.a, p.b)
