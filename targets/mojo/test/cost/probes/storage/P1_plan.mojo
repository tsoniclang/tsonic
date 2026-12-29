# owners with a cleanup method: not Deinitable; Mojo checks the plan
struct Tx(Movable, not Deinitable else "release must be printed"):
    var id: Int
    var name: String
    def __init__(out self, id: Int): self.id = id; self.name = String("tx") + String(id)
    def commit(deinit self): print("commit", self.name)
    def release(deinit self): print("release", self.name)
struct Failure(Movable, Copyable):
    var text: String
    def __init__(out self, var text: String): self.text = text^
@inline(.never)
def may_fail(x: Int) raises Failure -> Int:
    if x < 0: raise Failure("negative")
    return x
def save(x: Int) raises Failure -> Int:
    var tx = Tx(x)
    var r: Int
    try:
        r = may_fail(x)
    except e:
        tx^.release()
        raise e^
    tx^.commit()
    return r
# early return, break and a loop
def loops(n: Int) raises Failure -> Int:
    var a = Tx(100)
    var i = 0
    while True:
        if i == n: break
        var b = Tx(i)
        if i == 2:
            b^.release()
            a^.release()
            return 7
        i += 1
        b^.release()
    a^.release()
    return i
# replaced value of a variable and of a field through mut and through a pointer
struct Holder(Movable, not Deinitable):
    var tx: Tx
    var n: Int
    def __init__(out self): self.tx = Tx(1); self.n = 0
    def release(deinit self): self.tx^.release()
def replace(mut h: Holder):
    h.tx^.release()
    h.tx = Tx(2)
def replace_at(p: Pointer[Holder, MutUnsafeAnyOrigin]):
    ref t = p[].tx
    Pointer(to=t).unsafe_take_pointee().release()
    Pointer(to=t).unsafe_write(Tx(3))
def main():
    try:
        print(save(1)); print(loops(1)); print(loops(5)); 
        var h = Holder(); replace(h)
        replace_at(Pointer(to=h).unsafe_origin_cast[MutUnsafeAnyOrigin]())
        h^.release()
        print(save(-1))
    except e:
        print("caught", e.text)
