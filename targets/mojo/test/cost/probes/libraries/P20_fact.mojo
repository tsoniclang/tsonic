from std.sys import argv
import std.math as math
def main() raises:
    var n = Int(String(argv()[1]))
    print("factorial", n, math.factorial(n))
