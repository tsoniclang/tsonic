struct Row(Movable):
    var n: Int
    def __init__(out self, n: Int): self.n = n
    def __deinit__(deinit self): print("gone", self.n)
def main():
    def none(i: Int) -> Optional[Row]: return None
    var a = Array[Optional[Row], 3](fill_with=none)
    a[1] = Row(5)
    print(a[0] is None, a[1].value().n, a[2] is None)
