from std.time import perf_counter_ns


def main() raises:
    var inputs: List[String] = ["item/7", "items/7"]
    var state = 0
    var total = 0
    var begin = perf_counter_ns()
    for i in range(65536):
        state = (state * 25173 + 13849) & 65535
        var index = state >> 15
        if inputs[index].startswith("item/"):
            total += 1
    var elapsed = perf_counter_ns() - begin
    if total != 32768:
        raise Error("Wrong total")
    print(elapsed, total)
