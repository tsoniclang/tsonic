from std.time import perf_counter_ns


@inline(.never)
def f(a: Float64, b: Float64, c: Float64) -> Float64:
    return a * b + c


@inline(.never)
def chain(var a: Float64, b: Float64, c: Float64, n: Int) -> Float64:
    for _ in range(n):
        a = a * b + c
    return a


def main():
    var a = Float64(1) + Float64(2) ** Float64(-27)
    print(f(a, a, -(a * a)))
    var start = perf_counter_ns()
    var value = chain(1.00001, 0.9999999999, 0.000001, 50000000)
    print(value, perf_counter_ns() - start)
