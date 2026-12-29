from std.time import perf_counter_ns


@fieldwise_init
struct Local(Copyable, Movable):
    var message: String
    var host: Optional[Int]


def main() raises:
    var errors: List[Local] = [Local("open", None), Local("closed", None)]
    var state = 0
    var total = 0
    var begin = perf_counter_ns()
    for i in range(65536):
        state = (state * 25173 + 13849) & 65535
        var index = state >> 15
        if not errors[index].host:
            total += 1
    var elapsed = perf_counter_ns() - begin
    if total != 65536:
        raise Error("Wrong total")
    print(elapsed, total)
