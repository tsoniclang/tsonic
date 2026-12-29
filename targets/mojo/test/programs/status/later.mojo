from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Pending


def choose(mut loop: Loop, code: Int32):
    loop.status = code


def sleep(mut loop: Loop, milliseconds: UInt32) -> Pending[NoneType]:
    return loop.sleep(UInt64(milliseconds) * 1_000_000)
