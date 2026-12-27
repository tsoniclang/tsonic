# call exactly one overload
from shapes import pick, each, twice
def inc(x: Int) -> Int: return x + 1
def main():
    var a: Int32 = 1
    print(pick(a), pick(Int64(1)), pick(Float32(1)), pick[Int32](a))
    var f: def(Int64) thin -> String = pick
    print(f(3))
    var n = 0
    each[T=String, N=3](["a", "b"], n, "c")
    print(n, twice(inc, 1))
