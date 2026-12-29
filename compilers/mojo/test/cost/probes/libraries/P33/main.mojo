from std.time import perf_counter_ns
from timers import tick, finish
from tsonic_types import Function
from tsonic_runtime.fault import Failure


def run() raises Failure:
    var f = Function(7)
    try:
        for _ in range(3):
            var start = perf_counter_ns()
            var x = 1
            for _ in range(100000000):
                x = f.call(x)
            var direct = perf_counter_ns() - start
            start = perf_counter_ns()
            var y = 1
            for _ in range(100000000):
                y = tick(f, y)
            var trait_ns = perf_counter_ns() - start
            print(x == y, Float64(direct) / 1e8, Float64(trait_ns) / 1e8)
    finally:
        finish(f^)


def main():
    try:
        run()
    except error:
        print(error.text)
