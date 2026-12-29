# function* run(n: owned<int32>) { const tx = new Tx(n); try { for (let i = 0; i < n; i += 1) { step(i); yield text(i); } note(); } finally { log(tx) } }
# the written structure stays; `resume` leads to the place after the yield
from std.memory import MaybeUninit
struct Failure(Movable, Copyable):
    var text: String
    def __init__(out self, var text: String): self.text = text^
struct Tx(Movable, not Deinitable):
    var id: Int
    var name: String
    def __init__(out self, id: Int): self.id = id; self.name = "a rather long name for the transaction " + String(id)
    def release(deinit self): print("release", self.id)
def step(i: Int) raises Failure:
    if i == 2: raise Failure("two")
struct Run(Movable, not Deinitable):
    var state: UInt8       # 0 not started, 1 at the yield, 255 ended
    var closing: Bool
    var n: Int
    var i: Int
    var tx: MaybeUninit[Tx]
    var item: MaybeUninit[String]
    def __init__(out self, n: Int): self.state = 0; self.closing = False; self.n = n; self.i = 0; self.tx = {}; self.item = {}
    def step(mut self) raises Failure -> Bool:
        var resume = self.state
        if resume == 255: return False
        self.state = 255
        if resume == 0:
            if self.closing: return False
            self.tx.unsafe_write(Tx(self.n))
        # try with a finalizer; `way` says how the body was left: 0 end, 1 yield, 2 error, 3 closed
        var way: UInt8 = 0
        var pending: Optional[Failure] = None
        try:
            if resume == 0: self.i = 0
            while True:
                if resume == 0:
                    if not (self.i < self.n): break
                    step(self.i)
                    self.item.unsafe_write("item with a text that is long enough " + String(self.i))
                    self.state = 1
                    return True
                resume = 0
                if self.closing:
                    way = 3
                    break
                self.i += 1
            if way == 0: print("note")
        except e:
            way = 2
            pending = e^
        print("finally", self.tx.unsafe_assume_init().id, "way", way)
        Pointer(to=self.tx).unsafe_bitcast[Tx]().unsafe_take_pointee().release()
        if way == 2: raise pending.unsafe_take()
        return False
    def take(mut self) -> String: return Pointer(to=self.item).unsafe_bitcast[String]().unsafe_take_pointee()
    def close(mut self) raises Failure:
        self.closing = True
        _ = self.step()
    def forget(deinit self): self.tx^.unsafe_forget(); self.item^.unsafe_forget()
def use(n: Int, stop: Int) raises Failure:
    var s = Run(n)
    try:
        while s.step():
            var item = s.take()
            print(item)
            if item.endswith(String(stop)): break
    except e:
        s^.forget()
        raise e^
    try: s.close()
    except e:
        s^.forget()
        raise e^
    s^.forget()
def main():
    for c in [(2, 9), (2, 0), (5, 9), (0, 0)]:
        try: use(c[0], c[1])
        except e: print("caught", e.text)
