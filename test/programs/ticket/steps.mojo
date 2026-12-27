# Library behind the checked Ticket program. The loop owns a fresh counter per invocation.
from std.sys import argv
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Pending


@fieldwise_init
struct Ticket(Movable):
    var serial: Int

    def __deinit__(deinit self):
        print("end", self.serial)


struct Counter(Defaultable, Movable):
    var remaining: Int

    def __init__(out self):
        self.remaining = 0 if argv()[1] == "empty" else 3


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
