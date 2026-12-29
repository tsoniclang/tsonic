from tsonic_runtime.producer import Walking, walk
from tsonic_runtime.block import Address, addressof
from tsonic_runtime.fault import Failure


@fieldwise_init
struct Owner(Movable):
    var n: Int


@fieldwise_init
struct Series(Walking):
    comptime T = Int
    comptime Executor = Owner
    var at: Address

    def next(deinit self, loop: Owner) raises Failure -> Optional[Address]:
        return None

    def release(deinit self, loop: Owner) raises Failure:
        pass

    def consume[Visit: def(Owner, var Int) -> Bool](
        deinit self, loop: Owner, visit: Visit, mut stopped: Bool,
    ) raises Failure:
        for i in range(6):
            if not visit(loop, i):
                stopped = True
                return


def main() raises:
    var total = 0
    def visit(executor: Owner, var i: Int) {mut total} -> Bool:
        total += executor.n + i
        return i < 2

    var stopped = False
    var owner = Owner(7)
    try:
        var token = 0
        walk(Series(addressof(token)), owner, visit, stopped)
        if total != 24 or not stopped:
            raise Failure("executor or stop lost", "walk")
    except failure:
        raise Error(failure.text)
    print("three visits, stopped")
