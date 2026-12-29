from std.ffi import external_call
from tsonic_program.app.main import Ticket, accept, issue
from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Work


@fieldwise_init
struct Delivery(Work):
    comptime Result = Bool
    var caller: UInt64
    var ticket: Ticket

    def __deinit__(deinit self):
        # An order can be cancelled before it runs.
        self.ticket^.release()

    def run(deinit self) raises -> Bool:
        var remote = self.caller != external_call["pthread_self", UInt64]()
        accept(self.ticket^)
        return remote


def main():
    var loop = Loop()
    try:
        try:
            var ticket = issue(37)
            var caller = external_call["pthread_self", UInt64]()
            _ = Delivery(caller, issue(12))
            var pending = loop.work(Delivery(caller, ticket^))
            if loop.finish(pending^, "transfer"):
                print("done on worker")
        finally:
            loop^.end()
    except failure:
        print(failure.text)
