from tsonic_runtime.loop import Loop
from tsonic_runtime.task import Pending, Signal


def never(mut loop: Loop) -> Pending[NoneType]:
    return Signal(loop).pending()


def line(text: String):
    print(text, flush=True)
