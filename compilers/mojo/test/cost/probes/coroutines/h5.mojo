struct Loud(Movable):
    var n: Int
    def __init__(out self, n: Int):
        self.n = n
    def __deinit__(deinit self):
        print("released", self.n)
__async def half(n: Int) -> Int:
    return n // 2
__async def example(var held: Loud) -> Int:
    var v = __await half(held.n)
    print("used", held.n)
    return v
def main():
    var c = example(Loud(4))
    print("made, never awaited")
    _ = c^
    print("end")
