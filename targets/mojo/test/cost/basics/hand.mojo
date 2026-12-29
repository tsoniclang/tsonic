# The same functions as somebody would write them in Mojo.

from tsonic_runtime.fault import Failure


def chains(limit: Int32) -> Int32:
    var best: Int32 = 0
    for start in range(Int32(1), limit):
        var value = Int64(start)
        var length: Int32 = 0
        while value != 1:
            value = value // 2 if value % 2 == 0 else value * 3 + 1
            length += 1
        best = max(best, length)
    return best


def fib(n: Int32) -> Int32:
    return n if n < 2 else fib(n - 1) + fib(n - 2)


def calls(n: Int32) -> Int32:
    return fib(n)


def divisions(count: Int32, by: Int32) raises Failure -> Int32:
    var total: Int32 = 0
    for i in range(count):
        var one = by + (i & 7)
        var two = by + (i & 3)
        if one == 0 or two == 0:
            raise Failure("Division by zero", "hand")
        # Toward zero, as in C.
        total += trunc(i, one) + i - trunc(i, two) * two
    return total


@always_inline
def trunc(a: Int32, b: Int32) -> Int32:
    var down = a // b
    return down + 1 if down < 0 and down * b != a else down


def series(count: Int32) -> Float64:
    var total: Float64 = 0
    var sign: Float64 = 1
    for i in range(count):
        total += sign / (2 * Float64(i) + 1)
        sign = -sign
    return total * 4


def label(name: String, value: Int32) -> String:
    return String(name, ": ", value, ";")


def texts(count: Int32, name: String) -> Int32:
    var found: Int32 = 0
    for i in range(count):
        if label(name, i) != name:
            found += 1
    return found
