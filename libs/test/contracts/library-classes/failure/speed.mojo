from std.time import perf_counter_ns


@fieldwise_init
struct Local(Copyable, Movable):
    var message: String


def main() raises:
    var errors: List[Local] = [Local("open"), Local("closed")]
    var state = 0
    var total = 0
    var begin = perf_counter_ns()
    for i in range(65536):
        state = (state * 25173 + 13849) & 65535
        var index = state >> 15
        if errors[index].message == "open":
            total += 1
    var elapsed = perf_counter_ns() - begin
    if total != 32768:
        raise Error("Wrong total")
    print(elapsed, total)
