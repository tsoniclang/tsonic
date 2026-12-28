from std.time import perf_counter_ns


def exact(x: Float64) -> Bool:
    if not (x >= -2147483648.0 and x <= 2147483647.0):
        return False
    if x == 0.0 and Float64(1.0) / x < 0.0:
        return False
    return Float64(Int32(x)) == x


def main() raises:
    var inputs: List[Float64] = [3.0, 3.5]
    var state = 0
    var total = 0
    var begin = perf_counter_ns()
    for i in range(65536):
        state = (state * 25173 + 13849) & 65535
        var index = state >> 15
        if exact(inputs[index]):
            total += 1
    var elapsed = perf_counter_ns() - begin
    if total != 32768:
        raise Error("Wrong total")
    print(elapsed, total)
