from tsonic_runtime.fault import Failure
from tsonic_runtime.pool import startthread
from tsonic_runtime.task import Transfer, Outcome
from std.os import abort

@fieldwise_init
struct Claim(Transfer):
    comptime Result = Bool
    var error: Failure

    def run(deinit self) -> Outcome[Bool]:
        return Outcome[Bool](self.error.claim())

def main():
    try:
        for _ in range(32):
            var error = Failure("first", "origin")
            var job = startthread(Claim(error.copy()), "")
            var first = error.claim()
            var second = job^.join("")
            if first == second or not error.offered():
                abort("claims disagree")
    except failure:
        abort(failure.text)
    print("32 shared claims")
