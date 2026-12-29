from tsonic_runtime.fault import Failure
from tsonic_runtime.pool import startthread
from tsonic_runtime.task import Transfer, Outcome
from std.os import abort
from std.time import perf_counter_ns


@fieldwise_init
struct Claim(Transfer):
    comptime Result = Bool
    var error: Failure
    var delayed: Bool

    def run(deinit self) -> Outcome[Bool]:
        if self.delayed:
            while not self.error.offered():
                pass
            # Let the joiner enter the condition wait before publication.
            var start = perf_counter_ns()
            while perf_counter_ns() - start < 25_000_000:
                pass
        return Outcome[Bool](self.error.claim())


def main():
    try:
        var early = Failure("early", "origin")
        var published = startthread(Claim(early.copy(), False), "")
        var block = published.state.ptr()
        block[].lock.enter()
        while not block[].ready:
            _ = block[].changed.wait(block[].lock)
        block[].lock.leave()
        if not published^.join("") or early.claim():
            abort("early publication lost")

        var late = Failure("late", "origin")
        var delayed = startthread(Claim(late.copy(), True), "")
        if not late.claim() or delayed^.join(""):
            abort("late publication lost")

        for _ in range(32):
            var error = Failure("first", "origin")
            var job = startthread(Claim(error.copy(), False), "")
            var first = error.claim()
            var second = job^.join("")
            if first == second or not error.offered():
                abort("claims disagree")
    except failure:
        abort(failure.text)
    print("32 shared claims")
