# async function* rows(n) { const tx = new Tx(n); try { for (i..n) { const s = await load(i); yield s; } } finally { log(tx); } }
# async function use(n, stop) { let c = 0; for await (const row of rows(n)) { if (c === stop) break; c += 1; } return c; }
# step of an async sequence: 0 waits, 1 item, 2 end. The sequence lies in the frame of its loop.
from std.memory import MaybeUninit
struct Failure(Movable, Copyable):
    var text: String
    def __init__(out self, var text: String): self.text = text^
struct Tx(Movable, not Deinitable):
    var id: Int
    var name: String
    def __init__(out self, id: Int): self.id = id; self.name = "a rather long name for the transaction " + String(id)
    def release(deinit self): print("release", self.id, end="; ")
struct World(Movable):      # stands for the library: which loads are ready, which fail
    var ready: Int          # loads below this are ready
    var fails: Int
    def __init__(out self, ready: Int, fails: Int): self.ready = ready; self.fails = fails
comptime WorldAt = Pointer[World, MutUnsafeUntrackedOrigin]
struct Rows(Movable, not Deinitable):
    var state: UInt8        # 0 not started, 1 at the await, 2 at the yield, 255 ended
    var closing: Bool
    var full: Bool
    var n: Int
    var i: Int
    var world: WorldAt
    var tx: MaybeUninit[Tx]
    var item: MaybeUninit[String]
    def __init__(out self, n: Int, world: WorldAt): self.state = 0; self.closing = False; self.full = False; self.n = n; self.i = 0; self.world = world; self.tx = {}; self.item = {}
    def step(mut self) raises Failure -> UInt8:
        var resume = self.state
        if resume == 255: return 2
        self.state = 255
        if resume == 0:
            if self.closing: return 2
            self.tx.unsafe_write(Tx(self.n))
            self.i = 0
        var way: UInt8 = 0
        var pending: Optional[Failure] = None
        try:
            while True:
                if resume != 2:
                    if resume == 0 and not (self.i < self.n): break
                    if self.closing: 
                        way = 3
                        break
                    if self.i >= self.world[].ready:
                        self.state = 1
                        return 0
                    if self.i == self.world[].fails: raise Failure("load " + String(self.i))
                    self.item.unsafe_write("row with a text that is long enough " + String(self.i))
                    self.full = True
                    self.state = 2
                    return 1
                resume = 0
                if self.closing:
                    if self.full:
                        self.full = False
                        print("item released", end="; ")
                        Pointer(to=self.item).unsafe_bitcast[String]().unsafe_deinit_pointee()
                    way = 3
                    break
                self.i += 1
        except e:
            way = 2
            pending = e^
        print("finally way", way, end="; ")
        Pointer(to=self.tx).unsafe_bitcast[Tx]().unsafe_take_pointee().release()
        if way == 2: raise pending.unsafe_take()
        return 2
    def take(mut self) -> String:
        self.full = False
        return Pointer(to=self.item).unsafe_bitcast[String]().unsafe_take_pointee()
    def close(mut self) raises Failure:
        self.closing = True
        _ = self.step()
    def forget(deinit self): self.tx^.unsafe_forget(); self.item^.unsafe_forget()
struct Use(Movable, not Deinitable):
    var state: UInt8        # 0 not started, 1 in the loop, 255 ended
    var closing: Bool
    var n: Int
    var stop: Int
    var c: Int
    var world: WorldAt
    var rows: MaybeUninit[Rows]
    var result: Int
    def __init__(out self, n: Int, stop: Int, world: WorldAt): self.state = 0; self.closing = False; self.n = n; self.stop = stop; self.c = 0; self.world = world; self.rows = {}; self.result = 0
    def step(mut self) raises Failure -> Bool:
        var resume = self.state
        self.state = 255
        if resume == 0:
            if self.closing: return True
            self.rows.unsafe_write(Rows(self.n, self.world))
        ref rows = self.rows.unsafe_assume_init()
        if self.closing:
            try: rows.close()
            finally: Pointer(to=self.rows).unsafe_bitcast[Rows]().unsafe_take_pointee().forget()
            return True
        while True:
            var found: UInt8
            try: found = rows.step()
            except e:
                Pointer(to=self.rows).unsafe_bitcast[Rows]().unsafe_take_pointee().forget()
                raise e^
            if found == 0:
                self.state = 1
                return False
            if found == 2: break
            var row = rows.take()
            if self.c == self.stop:
                _ = row^
                try: rows.close()
                except e:
                    Pointer(to=self.rows).unsafe_bitcast[Rows]().unsafe_take_pointee().forget()
                    raise e^
                break
            self.c += 1
        Pointer(to=self.rows).unsafe_bitcast[Rows]().unsafe_take_pointee().forget()
        self.result = self.c
        return True
    def forget(deinit self): self.rows^.unsafe_forget()
def run(name: String, n: Int, stop: Int, var world: World, close_at: Int):
    var at = Pointer(to=world).unsafe_origin_cast[MutUnsafeUntrackedOrigin]()
    print(name, end=": ")
    var use = Use(n, stop, at)
    var waits = 0
    try:
        while True:
            if waits == close_at:
                use.closing = True
                _ = use.step()
                print("closed")
                break
            if use.step():
                print("result", use.result, "after waits", waits)
                break
            waits += 1
            var moved = use^          # the frame can be moved while it waits
            use = moved^
            at[].ready += 1
    except e: print("caught", e.text)
    use^.forget()
    _ = world^
def main():
    var world = World(100, -1)
    var at = Pointer(to=world).unsafe_origin_cast[MutUnsafeUntrackedOrigin]()
    for taken in [True, False]:
        var rows = Rows(3, at)
        try:
            _ = rows.step()
            if taken: print(rows.take(), end="; ")
            rows.close()
            print("again", rows.step())
        except e: print(e.text)
        rows^.forget()
    _ = world^
