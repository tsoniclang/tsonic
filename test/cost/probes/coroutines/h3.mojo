from std.runtime._asyncrt import _run
__async def one(n: Int) -> Int:
    return n + 1
__async def two(n: Int) -> Int:
    var v = __await one(n)
    return v + 1
__async def three(n: Int) -> Int:
    var v = __await two(n)
    return v + 1
__async def four(n: Int) -> Int:
    var v = __await three(n)
    return v + 1
def main():
    print(_run(four(1)))
