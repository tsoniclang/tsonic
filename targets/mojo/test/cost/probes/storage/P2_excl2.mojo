@inline(.never)
def two(mut a: Int32, mut b: Int32): a += 1; b += 2
def main():
    var l: List[Int32] = [1, 2, 3]
    two(l[0], l[1])
    print(l[0], l[1])
