# views as fields: a struct with an origin parameter that is always the wildcard; and the untracked origin
struct Loud(Movable):
    var n: Int
    def __init__(out self, n: Int): self.n = n
    def __deinit__(deinit self): print("gone", self.n)
struct View[o: MutOrigin](Movable, ImplicitlyCopyable):
    var at: Pointer[Loud, Self.o]
    def __init__(out self, at: Pointer[Loud, Self.o]): self.at = at
struct Outer[o: MutOrigin](Movable):
    var view: View[Self.o]
    var more: List[View[Self.o]]
    def __init__(out self, view: View[Self.o]): self.view = view; self.more = [view]
comptime W = MutUnsafeAnyOrigin
@inline(.never)
def make(at: Pointer[Loud, W]) -> Outer[W]: return Outer[W](View[W](at))
struct Hidden(Movable):
    var at: Pointer[Loud, MutUnsafeUntrackedOrigin]
    def __init__(out self, at: Pointer[Loud, MutUnsafeUntrackedOrigin]): self.at = at
def wild():
    var x = Loud(1)
    var v = make(Pointer(to=x).unsafe_origin_cast[W]())
    print("wild before")
    v.more[0].at[].n += 1
    print("wild use", v.view.at[].n)
def untracked():
    var x = Loud(3)
    var v = Hidden(Pointer(to=x).unsafe_origin_cast[MutUnsafeUntrackedOrigin]())
    print("untracked before")
    print("untracked use", v.at[].n)
def untracked_end():
    var x = Loud(5)
    var v = Hidden(Pointer(to=x).unsafe_origin_cast[MutUnsafeUntrackedOrigin]())
    print("explicit end before")
    print("explicit end use", v.at[].n)
    _ = x^
def main(): wild(); untracked(); untracked_end()
