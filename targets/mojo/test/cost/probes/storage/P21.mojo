# the body fails with E, then the releases throw A and B: every release runs once, B is what goes on
struct Failure(Movable, Copyable):
    var text: String
    def __init__(out self, var text: String): self.text = text^
struct Part(Movable, not Deinitable):
    var name: String
    def __init__(out self, var name: String): self.name = name^
    def release(deinit self, mut trace: String) raises Failure:
        trace += " " + self.name
        raise Failure(self.name)
def ordinary(mut trace: String) raises Failure:
    var b = Part("B")
    var a = Part("A")
    var pending: Optional[Failure] = None
    try: trace += "E"; raise Failure("E")
    except e: pending = e^
    try: a^.release(trace)
    except e: pending = e^
    try: b^.release(trace)
    except e: pending = e^
    if pending: raise pending.take()
struct Frame(Movable, not Deinitable):   # waits at a suspension, two owners are filled
    var b: Part
    var a: Part
    def __init__(out self): self.b = Part("B"); self.a = Part("A")
    def close(deinit self, mut trace: String) raises Failure:
        var pending: Optional[Failure] = None
        try: self.a^.release(trace)
        except e: pending = e^
        try: self.b^.release(trace)
        except e: pending = e^
        if pending: raise pending.take()
def closing(mut trace: String) raises Failure:       # the body around it fails with E, then closes the frame
    var f = Frame()
    var pending: Optional[Failure] = None
    try: trace += "E"; raise Failure("E")
    except e: pending = e^
    try: f^.close(trace)
    except e: pending = e^
    if pending: raise pending.take()
struct Box(Movable, not Deinitable):
    var part: Part
    def __init__(out self): self.part = Part("A")
    def give(deinit self) -> String: 
        var trace = String("")
        var name = self.part.name.copy()
        try: self.part^.release(trace)
        except e: pass
        return name^
def replace(mut box: Box, mut trace: String) raises Failure:   # box.part = new Part("N"); the old one fails with A
    var pending: Optional[Failure] = None
    var new = Part("N")
    var old = Pointer(to=box.part).unsafe_take_pointee()
    try: old^.release(trace)
    except e: pending = e^
    Pointer(to=box.part).unsafe_write(new^)
    if pending: raise pending.take()
def main():
    var box = Box()
    var seen = String("")
    var error = String("none")
    try: replace(box, seen)
    except e: error = e.text
    print("replacement trace", seen, "error", error, "stored", box^.give())
    for i in range(2):
        var trace = String("")
        try:
            if i == 0: ordinary(trace)
            else: closing(trace)
        except e: print("ordinary" if i == 0 else "closing", "trace", trace, "error", e.text)
