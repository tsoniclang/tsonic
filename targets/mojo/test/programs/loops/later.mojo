from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Pending, Work


struct Twice(Work):
    comptime Result = Int32
    var value: Int32

    def __init__(out self, value: Int32):
        self.value = value

    def run(deinit self) raises -> Int32:
        return self.value * 2


struct Refused(Work):
    comptime Result = Int32

    def __init__(out self):
        pass

    def run(deinit self) raises -> Int32:
        raise Error("no such number")


def sleep(mut loop: Loop, milliseconds: UInt32) -> Pending[NoneType]:
    return loop.sleep(UInt64(milliseconds) * 1_000_000)


def twice(mut loop: Loop, value: Int32) -> Pending[Int32]:
    return loop.work(Twice(value))


def lost(mut loop: Loop) -> Pending[Int32]:
    var pending = Pending[Int32](loop)
    _ = pending.sender(loop)
    return pending^


def refused(mut loop: Loop) -> Pending[Int32]:
    return loop.work(Refused())


def line(text: String):
    print(text)
