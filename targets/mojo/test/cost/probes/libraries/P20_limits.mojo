from std.sys import argv
import std.math as math
@inline(.never)
def index(l: List[Int], i: Int) -> Int: return l[i]
@inline(.never)
def indexSpan(l: Span[Int, _], i: Int) -> Int: return l[i]
@inline(.never)
def indexArray(l: Array[Int, 3], i: Int) -> Int: return l[i]
@inline(.never)
def opaque(i: Int) -> Int: return i
def main() raises:
    var c = String(argv()[1])
    var l: List[Int] = [1, 2, 3]
    var far = opaque(5)
    var e = List[Int]()
    var o: Optional[Int] = None
    if opaque(1) == 2: o = 7
    if c == "list": print(index(l, far))
    elif c == "listneg": print(index(l, opaque(-1)))
    elif c == "span": print(indexSpan(Span(l), far))
    elif c == "array":
        var a: Array[Int, 3] = [1, 2, 3]
        print(indexArray(a, far))
    elif c == "slice": print(len(l[opaque(1):opaque(9)]))
    elif c == "pop": print(e.pop())
    elif c == "optional": print(o.value())
    elif c == "divide": print(far // opaque(0))
    elif c == "modulo": print(far % opaque(0))
    elif c == "mindiv": print(Int.MIN // opaque(-1))
    elif c == "abs": print(abs(Int.MIN))
    elif c == "sqrt": print(math.sqrt(Float64(opaque(-1))))
    elif c == "log": print(math.log(Float64(opaque(0))))
    elif c == "sin": print(math.sin(Float64(opaque(1)) / 0.0))
    elif c == "gcd": print(math.gcd(Int.MIN, opaque(0)), math.gcd(0, 0))
    elif c == "shift": print(1 << opaque(64))
    elif c == "text": print(String("aé")[byte=opaque(9)])
    elif c == "atof": print(atof("no"))
    elif c == "min": print(min(far, 3), max(far, 3))
