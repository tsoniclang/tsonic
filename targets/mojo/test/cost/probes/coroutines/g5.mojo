from std.runtime._asyncrt import _run
from std.time import perf_counter_ns
__async def f0(n: Int) -> Int:
    return n
__async def f1(n: Int) -> Int:
    var a = n * 3
    var b = n ^ 1
    var v = __await f0(n + 1)
    return (v + a % 1000 + b + n) % 100000
__async def f2(n: Int) -> Int:
    var a = n * 3
    var b = n ^ 2
    var v = __await f1(n + 1)
    return (v + a % 1000 + b + n) % 100000
__async def loop(count: Int) -> Int:
    var sum = 0
    for i in range(count):
        sum += Int(__await f2(Int(i % 1000)))
    return sum
def main() raises:
    var best: Int = 1 << 62
    var sum = 0
    for _ in range(9):
        var start = perf_counter_ns()
        sum = _run(loop(400000))
        best = min(best, Int(perf_counter_ns() - start))
    print(3, 'deep native', 'yes', Float64(best) / 400000, 'ns', sum)
