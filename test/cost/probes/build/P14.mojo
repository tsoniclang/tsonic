def down(n: Int) -> Int: return 0 if n == 0 else down(n - 1) + (n & 1)
def main():
    print(down(100000))
    var s = String("aé😀z")
    for c in s.codepoints(): print(Int(c), end=" ")
    for c in s.codepoint_slices(): print(c.byte_length(), end=" ")
    print()
    var l: List[Int32] = [1, 2, 3]
    var v = Span(l)[1:3]
    print(len(v), v[0], l.capacity())
