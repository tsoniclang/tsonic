from app.other import Other, ping
from app.text.render import render
struct Main(Movable):
    var n: Int32
    var others: List[Other]
    def __init__(out self): self.n = 1; self.others = []
def pong(n: Int) -> Int: return n if n == 0 else ping(n - 1)
def main():
    var m = Main()
    m.others.append(Other())
    print(len(m.others), pong(5), render("x"))
