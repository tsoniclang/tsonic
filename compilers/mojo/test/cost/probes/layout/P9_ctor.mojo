# a constructor that fails after each field; fields with a cleanup and automatic ones
struct Failure(Movable, Copyable):
    var text: String
    def __init__(out self, var text: String): self.text = text^
struct Tx(Movable, not Deinitable):
    var id: Int
    var name: String
    def __init__(out self, id: Int): self.id = id; self.name = "a rather long name for the transaction " + String(id)
    def release(deinit self): print("release", self.id)
def step(n: Int, at: Int) raises Failure:
    if n == at: raise Failure("step " + String(n))
struct Two(Movable, not Deinitable):
    var a: Tx
    var label: String
    var b: Tx
    def __init__(out self, at: Int) raises Failure:
        step(0, at)
        self.a = Tx(1)
        try: step(1, at)
        except e:
            self.a^.release()
            raise e^
        self.label = "a label that needs memory of its own " + String(at)
        self.b = Tx(2)
        try: step(2, at)
        except e:
            self^.release()
            raise e^
    def release(deinit self):
        print("hook")
        self.b^.release()
        self.a^.release()
def main():
    for at in range(4):
        try:
            var t = Two(at)
            print("made", t.label)
            t^.release()
        except e: print(e.text)
