from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Handler, Loop
from tsonic_runtime.task import Pending


struct Stop(Handler):
    def __init__(out self):
        pass

    def end(deinit self, mut loop: Loop) raises Failure:
        pass

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        raise Failure("timer failed", "later.mojo")


def fail(mut loop: Loop, milliseconds: UInt32):
    _ = loop.call(UInt64(milliseconds) * 1_000_000, Stop())


def sleep(mut loop: Loop, milliseconds: UInt32) -> Pending[NoneType]:
    return loop.sleep(UInt64(milliseconds) * 1_000_000)


def line(text: String):
    print(text)
