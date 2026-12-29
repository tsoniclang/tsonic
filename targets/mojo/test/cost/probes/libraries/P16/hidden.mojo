struct Hid(Movable):
    var _p: Pointer[Int, MutUnsafeUntrackedOrigin]
    var open: Int
    def __init__(out self, p: Pointer[Int, MutUnsafeUntrackedOrigin]): self._p = p; self.open = 1
    def _secret(self): pass
    def keep[o: MutOrigin](mut self, x: Pointer[Int, o]): pass
struct If[T: AnyType]:
    var n: Int
    def __init__(out self): self.n = 0
    def only(self) where conforms_to(Self.T, Copyable): pass
