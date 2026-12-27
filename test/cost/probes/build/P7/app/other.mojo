from app.main_ import Main, pong
struct Other(Movable):
    var mains: List[Main]
    def __init__(out self): self.mains = []
def ping(n: Int) -> Int: return n if n == 0 else pong(n - 1)
