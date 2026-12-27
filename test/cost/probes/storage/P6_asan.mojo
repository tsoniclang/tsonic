struct B(Movable):
    var l: List[Int]
    def __init__(out self): self.l = [1, 2, 3]
def main():
    var x = B()
    var p = Pointer(to=x).unsafe_origin_cast[MutUnsafeUntrackedOrigin]()
    print("before")
    print(p[].l[1])
