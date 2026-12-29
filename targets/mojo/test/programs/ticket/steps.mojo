# Library behind the checked Ticket program. The loop owns a fresh counter per invocation.
from std.sys import argv
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Pending
from tsonic_runtime.producer import NativeSequence, Producer


@fieldwise_init
struct Ticket(Movable):
    var serial: Int

    def __deinit__(deinit self):
        print("end", self.serial)


struct Counter(Defaultable, Movable):
    var remaining: Int

    def __init__(out self):
        self.remaining = 0 if argv()[1] == "empty" or argv()[1] == "end" else 3


def more(mut counter: Counter) -> Bool:
    print("more", counter.remaining)
    if counter.remaining == 0:
        return False
    counter.remaining -= 1
    return True


def check() raises Failure:
    print("check")
    if argv()[1] == "check":
        raise Failure("check failed", "provider")


def tick(mut loop: Loop) -> Pending[NoneType]:
    print("tick")
    var mode = argv()[1]
    if mode == "ready":
        return Pending[NoneType](None)
    if mode == "delivery":
        var pending = Pending[NoneType](loop)
        pending.sender(loop).fail("delivery failed")
        return pending^
    if mode == "close":
        return Pending[NoneType](loop)
    return loop.sleep(0)


def record():
    print("record")


struct Ending(Producer):
    comptime Item = Int32

    def __init__(out self):
        pass

    def next(mut self) raises Failure -> Optional[Self.Item]:
        raise Failure("unexpected next", "provider")

    def close(deinit self, started: Bool) raises Failure:
        if started:
            raise Failure("unexpected request", "provider")
        print("E")
        if argv()[1] != "empty":
            raise Failure("E_error", "provider")


def endTicket() -> NativeSequence[Int32]:
    print("endTicket")
    return NativeSequence[Int32](Ending())
