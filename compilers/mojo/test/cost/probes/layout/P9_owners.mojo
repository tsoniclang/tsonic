from std.memory import MaybeUninit
struct Tx(Movable, not Deinitable):
    var id: Int
    var name: String
    def __init__(out self, id: Int): self.id = id; self.name = "a rather long name for the transaction " + String(id)
    def release(deinit self): print("release", self.id, self.name.byte_length())
def drop_tx(var x: Tx): x^.release()
def main():
    var l = List[Tx]()
    l.append(Tx(1)); l.append(Tx(2)); l.append(Tx(3))
    var x = l.pop(0); x^.release()
    # list release, last one first
    while len(l) > 0: l.pop().release()
    l^.deinit_with(drop_tx)
    var a = Array[Tx, 3](fill_with=lambda (i: Int) -> Tx: Tx(10 + i))
    a[1].id = 99
    # array: move out each place, last one first
    var p = a.unsafe_ptr().unsafe_origin_cast[MutUnsafeUntrackedOrigin]()
    for i in reversed(range(3)): p.unsafe_offset(i).unsafe_take_pointee().release()
    __mlir_op.`lit.ownership.mark_destroyed`(__get_mvalue_as_litref(a))
